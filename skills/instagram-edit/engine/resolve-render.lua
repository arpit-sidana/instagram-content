-- Run separately after checking picture, titles and sound in the new project.
-- Batch data contains only the expected project, timelines and local directory.
local project=resolve:GetProjectManager():GetCurrentProject()
assert(project:GetName()==batch.project and project:GetTimelineCount()==#batch.jobs,"Open the intended project")
assert(not project:IsRenderingInProgress(),"Wait for the active render")
for _,job in ipairs(project:GetRenderJobList()) do
    assert(job.TargetDir~=batch.masters and job.TargetDir~=batch.masters.."/","This destination is already queued")
end
local codec
for label,key in pairs(project:GetRenderCodecs("mov")) do
    if key=="apcn" or tostring(label):find("ProRes 422$") then codec=key end
end
assert(codec,"ProRes 422 is unavailable on this installation")
local timelines={}
for i,job in ipairs(batch.jobs) do
    local tl=project:GetTimelineByIndex(i)
    assert(tl:GetName()==job.name and tl:GetEndFrame()-tl:GetStartFrame()==job.frames,"Timeline changed")
    local s=tl:GetSettings()
    assert(tonumber(s.timelineFrameRate)==job.fps and tonumber(s.timelineResolutionWidth)==job.width
           and tonumber(s.timelineResolutionHeight)==job.height,"Timeline format changed")
    assert(#tl:GetItemListInTrack("video",1)==job.shots,"Picture edits changed")
    timelines[i]=tl
end
local ids={}
for i,job in ipairs(batch.jobs) do
    assert(project:SetCurrentTimeline(timelines[i]),"Timeline switch failed")
    if project:GetCurrentRenderMode()~=1 then project:SetCurrentRenderMode(1) end
    assert(project:GetCurrentRenderMode()==1,"Set single clip mode")
    assert(project:SetCurrentRenderFormatAndCodec("mov",codec),"Check render format")
    project:SetRenderSettings({SelectAllFrames=true,TargetDir=batch.masters,CustomName=job.file,ExportVideo=true,ExportAudio=job.audio})
    project:SetRenderSettings({FormatWidth=job.width,FormatHeight=job.height})
    project:SetRenderSettings({FrameRate=job.fps})
    if job.audio then
        project:SetRenderSettings({AudioBitDepth=24})
        project:SetRenderSettings({AudioSampleRate=48000})
    end
    local id=project:AddRenderJob()
    assert(type(id)=="string" and #id>0,"Unable to queue render")
    local queued
    for _,r in ipairs(project:GetRenderJobList()) do
        if r.JobId==id then queued=r end
    end
    assert(queued and (queued.TargetDir==batch.masters or queued.TargetDir==batch.masters.."/"),"Unexpected output folder")
    assert(queued.OutputFilename==job.file..".mov" and queued.TimelineName==job.name,"Check the queued filename and timeline")
    assert(tonumber(queued.FormatWidth)==job.width and tonumber(queued.FormatHeight)==job.height,"Check render dimensions")
    ids[#ids+1]=id
end
assert(#ids==#batch.jobs and project:StartRendering(ids,false),"Batch did not start")
