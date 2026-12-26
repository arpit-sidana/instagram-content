-- Generated for Resolve's internal Workspace menu. Keep this private with the media.
-- No runtime filesystem APIs, external scripting, project loads or render jobs.
local function must(value, message)
    if not value then error(message, 2) end
    return value
end
local function configure(obj, key, value)
    local current = obj:GetSettings()[key]
    if tostring(current) ~= tostring(value) then obj:SetSettings({[key]=tostring(value)}) end
end
local function canvas(obj, plan)
    configure(obj, "timelineFrameRate", plan.fps)
    configure(obj, "timelineResolutionWidth", plan.width)
    configure(obj, "timelineResolutionHeight", plan.height)
    configure(obj, "timelinePixelAspectRatio", "square")
    configure(obj, "timelineOutputResMatchTimelineRes", 1)
    local s = obj:GetSettings()
    must(tonumber(s.timelineResolutionWidth)==plan.width and tonumber(s.timelineResolutionHeight)==plan.height
        and tonumber(s.timelineFrameRate)==plan.fps, "Check the timeline resolution and frame rate")
end
local function folder(pool, parent, name)
    return must(pool:AddSubFolder(parent,name), "Could not create bin "..name)
end
local function import(pool, bin, path)
    must(pool:SetCurrentFolder(bin), "Could not select import bin")
    local media = pool:ImportMedia({{FilePath=path}})
    if not (media and media[1]) then media = pool:ImportMedia({path}) end
    must(media and #media==1, "Check this media file: "..path)
    return media[1]
end
local function audioEnd(item, stop)
    -- An audio item's integer endpoint can truncate when project and timeline
    -- rates differ. Read sample-accurate time before changing any edit.
    return math.abs(item:GetEnd(true)-stop)<0.05
end
local function checkRange(tl, item, r, audio)
    local start = tl:GetStartFrame()
    local aligned = audio and audioEnd(item,start+r.b) or (not audio and item:GetEnd()==start+r.b)
    must(item:GetStart()==start+r.a and aligned, "Unexpected duration or position for "..r.name)
end
local function append(pool, tl, media, row, kind, track, still)
    local spec = {mediaPoolItem=media,mediaType=kind,trackIndex=track,recordFrame=tl:GetStartFrame()+row.a}
    if still then spec.startFrame=0; spec.endFrame=row.b-row.a-1 end
    local result = pool:AppendToTimeline({spec})
    local item = must(result and result[1], "Could not add "..row.name)
    local stop = tl:GetStartFrame()+row.b
    -- Trim the two-frame WAV tail on the timeline, after Resolve reads the full source.
    if kind==2 then
        if not audioEnd(item,stop) then item:SetEnd(stop,true,false) end
        if not audioEnd(item,stop) then item:SetEnd(stop+0.001,true,false) end
    elseif item:GetEnd()~=stop then item:SetEnd(stop) end
    checkRange(tl,item,row,kind==2)
    item:SetName(row.name)
    return item
end
local function ensureTrack(tl,kind,index,name)
    while tl:GetTrackCount(kind)<index do
        local ok
        if kind=="audio" then ok=tl:AddTrack(kind,"stereo") else ok=tl:AddTrack(kind) end
        must(ok,"Cannot create "..kind.." track")
    end
    tl:SetTrackName(kind,index,name)
end
local function assemble(plan, project, pool, root)
    local tl = plan.timeline
    project:SetCurrentTimeline(tl)
    must(project:GetCurrentTimeline():GetUniqueId()==tl:GetUniqueId(),"Timeline changed")
    local bin = folder(pool,root,plan.name)
    local shots = folder(pool,bin,"Picture")
    local tracks = {[1]=plan.video}
    ensureTrack(tl,"video",1,"Picture")
    for _,r in ipairs(plan.video) do
        local item = append(pool,tl,import(pool,shots,r.path),r,1,1,false)
        if r.lut then
            local graph=must(item:GetNodeGraph(),"No grading node graph for "..r.name)
            must(graph:SetLUT(1,r.lut),"Resolve must already recognize LUT "..r.lut)
            local actual=graph:GetLUT(1)
            must(actual and actual~="", "No LUT readback for "..r.name)
            graph:SetNodeLabel(1,r.name)
        end
    end
    if plan.audio then
        ensureTrack(tl,"audio",1,"Stereo mix")
        local mix = import(pool,folder(pool,bin,"Audio"),plan.audio.path)
        append(pool,tl,mix,plan.audio,2,1,false)
    end
    local titles,cache=nil,{}
    for _,r in ipairs(plan.titles) do
        titles=titles or folder(pool,bin,"Titles")
        cache[r.path]=cache[r.path] or import(pool,titles,r.path)
        if not tracks[r.track] then
            ensureTrack(tl,"video",r.track,"Titles "..(r.track-1))
            tracks[r.track]={}
        end
        local title=append(pool,tl,cache[r.path],r,1,r.track,true)
        table.insert(tracks[r.track],r)
        if r.fadeIn+r.fadeOut>0 then
            must(title:SetFades({FadeIn=r.fadeIn,FadeOut=r.fadeOut}),"Cannot set fades for "..r.name)
            local f=title:GetFades()
            must(f and tonumber(f.FadeIn or 0)==r.fadeIn and tonumber(f.FadeOut or 0)==r.fadeOut,"Check fades for "..r.name)
        end
    end
    local function verify(kind,index,rows)
        local items=tl:GetItemListInTrack(kind,index) or {}
        must(#items==#rows,"Unexpected track item count")
        table.sort(items,function(a,b) return a:GetStart()<b:GetStart() end)
        for i,item in ipairs(items) do checkRange(tl,item,rows[i],kind=="audio") end
    end
    for index,rows in ipairs(tracks) do verify("video",index,rows) end
    if plan.audio then verify("audio",1,{plan.audio}) end
    must(tl:GetEndFrame()-tl:GetStartFrame()==plan.frames,"Check duration of "..plan.name)
    tl:SetCurrentTimecode(tl:GetStartTimecode())
    print("Verified "..plan.name.." at "..plan.frames.." frames")
end
local function main()
    local app=resolve or Resolve()
    local pm=app:GetProjectManager()
    local library=pm:GetCurrentProjectLibrary()
    must(library and library.ProjectLibraryType=="Local","Select a local project library")
    for _,name in ipairs(pm:GetProjectListInCurrentFolder()) do
        must(name:lower()~=build.project:lower(),"A project with that name already exists")
    end
    local project=must(pm:CreateProject(build.project),"Choose a fresh project name")
    local id=project:GetUniqueId()
    local function protect()
        local active=pm:GetCurrentProject()
        must(id and active:GetUniqueId()==id and active:GetName()==build.project,"Active project changed")
    end
    protect()
    must(project:GetTimelineCount()==0,"Expected an empty new project")
    canvas(project,build.plans[1])
    configure(project,"timelineSampleRate",48000)
    configure(project,"colorScienceMode","davinciYRGB")
    local pool=project:GetMediaPool()
    local root=pool:GetRootFolder()
    project:RefreshLUTList()
    for _,plan in ipairs(build.plans) do
        protect()
        local tl=must(pool:CreateEmptyTimeline(plan.name),"Cannot create "..plan.name)
        project:SetCurrentTimeline(tl)
        configure(tl,"useCustomSettings",1)
        canvas(tl,plan)
        tl:SetStartTimecode("00:00:00:00")
        plan.timeline=tl
    end
    for _,plan in ipairs(build.plans) do protect(); assemble(plan,project,pool,root) end
    protect()
    if #build.cards>0 then
        local cards=folder(pool,root,"Postcards")
        for _,path in ipairs(build.cards) do import(pool,cards,path) end
        must(#cards:GetClipList()==#build.cards,"Check postcard count")
    end
    pool:SetCurrentFolder(root)
    project:SetCurrentTimeline(build.plans[1].timeline)
    must(project:GetTimelineCount()==#build.plans,"Timeline count changed")
    protect()
    must(pm:SaveProject(),"Could not save the project")
    protect()
    must(pm:ExportProject(build.project,build.backup,true),"Project saved. Check the backup location.")
    print("Saved "..build.project.." and exported "..build.backup)
end
main()
