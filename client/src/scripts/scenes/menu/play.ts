import { BaseGEL, parseJSONC, random } from "common/engine/core.ts";
import { type MenuScene } from "./scene.ts";
import { MenuSubScene } from "./subscenes.ts";
import { HideElement, ShowElement, Sound } from "common/engine/web.ts";
import { RoomClient, RoomSnapshot } from "../../main/room.ts";
import { GameConstants } from "common/scripts/others/constants.ts";
import { input_popup, warning_popup, yes_no_popup } from "./def.ts";
import { download_file, is_binary, is_binary_computer } from "../../main/desktop.ts";
import { sources } from "../../main/config.ts";

export interface CampaignLevelInfo{
    path:string
    chapter:number
    chapter_name:string
    number:number
    name:string
    description:string
    location:string
    date:string
    difficulty:string
    card_color:string
    card_color2?:string
    card_background?:string
    card_icon?:string
    completed:boolean
    start_question?:({
        type:"yn",
    })&{
        question:string
    }
}
export interface CampaignInfo{
    chapters:{name:string,levels:CampaignLevelInfo[]}[]
}

export async function load_campaign_info(menu:MenuScene,path:string="scripts/campaign"):Promise<CampaignInfo>{
    const info:CampaignInfo={chapters:[]}
    try{
        const main=parseJSONC(await menu.app.fs.read_file(path+"/main.jsonc"))
        let number=1
        for(const [c,chapter] of ((main.charpters??[]) as {name?:string,levels?:string[]}[]).entries()){
            const name=chapter.name??`${c+1}`
            const levels:CampaignLevelInfo[]=[]
            for(const level_path of chapter.levels??[]){
                let level:Record<string,any>={}
                let meta:Record<string,any>={}
                try{
                    level=parseJSONC(await menu.app.fs.read_file(`${path}/${level_path}/level.jsonc`))
                    meta=level.meta??{}
                }catch{/**/}
                levels.push({
                    path:`${path}/${level_path}`,
                    chapter:c,
                    chapter_name:name,
                    number:number++,
                    name:meta.name??level_path.split("/").pop()!,
                    description:meta.description??"",
                    location:meta.location??"",
                    date:meta.date??"",
                    difficulty:meta.difficulty??"",
                    card_color:meta.card?.color??"#fff",
                    card_color2:meta.card?.color2,
                    card_background:meta.card?.background,
                    card_icon:meta.card?.icon,
                    completed:false,
                    start_question:level.start_question
                })
            }
            info.chapters.push({name,levels})
        }
    }catch(e){
        console.error(e)
    }
    return info
}

function esc(text:string|number):string{
    return String(text).replace(/[&<>"']/g,(c)=>`&#${c.charCodeAt(0)};`)
}

export interface ListItemAction{
    text:string
    color:string
    on_click():void
}
function list_item(scene:MenuPlayScene,content:string,actions:ListItemAction[]=[]):HTMLDivElement{
    const item=document.createElement("div")
    item.className="mp-list-item"
    item.innerHTML=content
    if(actions.length){
        const container=document.createElement("div")
        container.className="actions"
        for(const a of actions){
            const button=document.createElement("button")
            button.className=`btn-${a.color}`
            button.textContent=a.text
            button.onclick=()=>{
                scene.app.menu.app.sounds.play(scene.app.menu.sounds.click)
                a.on_click()
            }
            container.appendChild(button)
        }
        item.appendChild(container)
    }
    return item
}

export interface PlayModeView{
    on_open?():void
    on_key?(e:KeyboardEvent):boolean
}
export interface PlayModeDef{
    id:string
    color:string
    size:"primary"|"secondary"|"extra"|"small"
    regenerate?:boolean
    generate(scene:MenuPlayScene,section:HTMLElement,button:HTMLButtonElement):PlayModeView|void
}

export const custom_config:{mode:string,settings:Record<string,unknown>}={mode:"normal",settings:{}}

export const play_modes:PlayModeDef[]=[
    {
        id:"online",
        size:"primary",
        color:"green",
        regenerate:true,
        generate(scene,section,button){
            const api=scene.app.menu.app.api_public
            const ok=api?.regions?.length!==undefined&&api.regions.length>0
            button.classList.toggle("btn-green-adv",!!ok)
            button.classList.toggle("btn-orange-adv",!ok)
            button.querySelector(".status")?.remove()
            if(!ok){
                button.insertAdjacentHTML("beforeend",`<span class="status">${esc(scene.app.menu.app.translation.get("menu.play.status-offline"))}</span>`)
                section.innerHTML=`
<div class="mp-unavailable">
    <div class="icon">!</div>
    <h2 class="span-text-base">${esc(scene.app.menu.app.translation.get("menu.play.unavailable"))}</h2>
    <p>${esc(scene.app.menu.app.translation.get("menu.play.unavailable-desc"))}</p>
    <div class="mp-row">
        <button class="btn-blue" data-goto="campaign">${esc(scene.app.menu.app.translation.get("menu.play.mode-campaign"))}</button>
        <button class="btn-blue" data-goto="custom">${esc(scene.app.menu.app.translation.get("menu.play.mode-custom"))}</button>
    </div>
</div>`
                return
            }

            section.innerHTML=`
<h2 class="span-text-base section-title">${esc(scene.app.menu.app.translation.get("menu.play.select-mode"))}</h2>
<div class="online-modes"></div>
<div class="online-footer"><button class="btn-green mp-play-btn">${esc(scene.app.menu.app.translation.get("menu.play.start"))}</button></div>`
            const list=section.querySelector(".online-modes") as HTMLDivElement
            let selected=0
            for(const option of api.play_options??[]){
                for(const config of option.content??[]){
                    const card=document.createElement("button")
                    card.className="btn-green-adv online-mode"
                    card.classList.toggle("active",list.children.length===selected)
                    card.innerHTML=`
<span class="name">${esc(scene.app.menu.app.translation.get(option.tname??"",{},option.name??config.name??config.mode))}</span>
<span class="mp-muted">${esc(scene.app.menu.app.translation.get("modes.group_size."+(config.settings?.group_size??1)))}</span>`
                    const index=list.children.length
                    card.onclick=()=>{
                        scene.app.menu.app.sounds.play(scene.app.menu.sounds.click)
                        selected=index
                        for(const c of list.children)c.classList.toggle("active",c===card)
                    }
                    list.appendChild(card)
                }
            }
            const btn_play=section.querySelector(".mp-play-btn") as HTMLButtonElement
            btn_play.onclick=async()=>{
                try{
                    scene.app.menu.app.scene=scene.app.menu.app.loading_scene
                    await scene.app.menu.app.play("online",{mode:selected})
                }catch{
                    scene.app.menu.app.scene=scene.app.menu
                }
            }
            if(!list.children.length)list.innerHTML=`<div class="mp-empty">${esc(scene.app.menu.app.translation.get("menu.play.no-modes"))}</div>`
        }
    },
    {
        id:"campaign",
        size:"secondary",
        color:"blue",
        generate(scene,section){
            const chapters=scene.campaign.chapters
            let chapter=0
            let level=0
            let open_card:HTMLElement|undefined

            section.innerHTML=`
<div class="header">
    <h2 class="span-text-base text-title">${esc(scene.app.menu.app.translation.get(`menu.play.mode-campaign`))}</h2>
    <div class="mp-row">
        <button class="btn-green mp-play-btn">${esc(scene.app.menu.app.translation.get("menu.play.continue"))}</button>
        <button class="btn-blue mp-play-btn">${esc(scene.app.menu.app.translation.get("menu.play.new-game"))}</button>
    </div>
</div>
<div class="groups"></div>
<div class="carousel">
    <button class="btn-blue arrow" data-dir="-1">&#9664;</button>
    <div class="track"></div>
    <button class="btn-blue arrow" data-dir="1">&#9654;</button>
</div>
<div class="dots"></div>
<div class="level-details"></div>`
            const groups=section.querySelector(".groups") as HTMLDivElement
            const track=section.querySelector(".track") as HTMLDivElement
            const dots=section.querySelector(".dots") as HTMLDivElement
            const arrows=[...section.querySelectorAll<HTMLButtonElement>(".arrow")]
            const details=section.querySelector(".level-details") as HTMLDivElement

            const levels=()=>chapters[chapter]?.levels??[]
            const update=()=>{
                ;[...track.children].forEach((card,i)=>{
                    const d=i-level
                    const a=Math.abs(d)
                    const el=card as HTMLElement
                    el.style.setProperty("--d",String(d))
                    el.style.setProperty("--a",String(a))
                    el.style.zIndex=String(10-a)
                    el.style.opacity=a>2?"0":String(1-a*0.3)
                    el.style.pointerEvents=a>2?"none":""
                    el.classList.toggle("focused",d===0)
                })
                ;[...dots.children].forEach((dot,i)=>dot.classList.toggle("active",i===level))
                arrows[0].disabled=level<=0
                arrows[1].disabled=level>=levels().length-1
            }
            const focus=(index:number)=>{
                if(open_card)return
                const delta_level=level-index
                level=Math.max(0,Math.min(index,levels().length-1))
                if(delta_level!==0)scene.app.menu.app.sounds.play(scene.app.menu.sounds[delta_level>0?"card_slideout":"card_slidein"])
                update()
            }
            const close=()=>{
                if(!open_card)return
                const card=open_card
                open_card=undefined
                section.classList.remove("details-open")
                const a=card.getBoundingClientRect()
                const b=details.getBoundingClientRect()
                details.animate([
                    {transform:"none",opacity:1},
                    {transform:`translate(${a.left-b.left}px,${a.top-b.top}px) scale(${a.width/b.width},${a.height/b.height})`,opacity:0},
                ],{duration:220,easing:"ease-in"}).finished.then(()=>{
                    if(!open_card)details.classList.remove("open")
                    scene.app.menu.app.sounds.play((scene.app.menu.sounds as Record<string,Sound|undefined>)["card_close_"+random.int(1,2)])
                }).catch(()=>{})
            }
            const open=(card:HTMLElement,info:CampaignLevelInfo)=>{
                scene.app.menu.app.sounds.play((scene.app.menu.sounds as Record<string,Sound|undefined>)["card_open_"+random.int(1,2)])
                open_card=card
                details.innerHTML=`
<button class="btn-red close">X</button>
<span class="num">${info.number}</span>
<h2 class="span-text-base name">${esc(info.name)}</h2>
<span class="date">${esc(info.date)}</span>
<div class="info">
    <span><b>${esc(scene.app.menu.app.translation.get("menu.play.chapter"))}</b> ${esc(info.chapter_name)}</span>
    ${info.location?`<span><b>${esc(scene.app.menu.app.translation.get("menu.play.location"))}</b> ${esc(info.location)}</span>`:""}
    ${info.difficulty?`<span><b>${esc(scene.app.menu.app.translation.get("menu.play.difficulty"))}</b> ${esc(info.difficulty)}</span>`:""}
</div>
<p>${esc(info.description)}</p>
<button class="btn-green mp-play-btn">${esc(scene.app.menu.app.translation.get("menu.play.start-level"))}</button>`
                ;(details.querySelector(".mp-play-btn") as HTMLButtonElement).onclick=async()=>{
                    const app=scene.app.menu.app
                    app.sounds.play(scene.app.menu.sounds.click)
    
                    let question_response=undefined
                    if(info.start_question){
                        if(info.start_question.type==="yn"){
                            question_response=await scene.app.menu.popup.popup(yes_no_popup(app.translation.get(info.start_question.question)))
                        }
                    }

                    app.scene=app.loading_scene
                    
                    try{
                        await app.play("worker",{config:{
                            level:{
                                path:info.path,
                                start_question:question_response
                            }
                        }})
                    }catch(e){
                        console.error(e)
                        await app.play_scene.close()
                        app.scene=app.menu_scene
                    }
                }
                ;(details.querySelector(".close") as HTMLButtonElement).onclick=()=>{
                    scene.app.menu.app.sounds.play(scene.app.menu.sounds.click)
                    close()
                }
                details.style.setProperty("--main-color-1",info.card_color)
                details.style.setProperty("--main-color-2",info.card_color2??info.card_color)
                details.style.setProperty("--main-background",info.card_background??"")
                details.classList.add("open")
                section.classList.add("details-open")
                const a=card.getBoundingClientRect()
                const b=details.getBoundingClientRect()
                details.animate([
                    {transform:`translate(${a.left-b.left}px,${a.top-b.top}px) scale(${a.width/b.width},${a.height/b.height})`,opacity:0.5},
                    {transform:"none",opacity:1},
                ],{duration:300,easing:"cubic-bezier(.2,.8,.2,1)"})
            }
            const select_chapter=(index:number)=>{
                if(open_card||!chapters.length)return
                index=Math.max(0,Math.min(index,chapters.length-1))
                if(index!==chapter)level=0
                chapter=index
                ;[...groups.children].forEach((c,i)=>c.classList.toggle("active",i===index))
                track.replaceChildren()
                dots.replaceChildren()
                levels().forEach((info,i)=>{
                    const card=document.createElement("div")
                    card.className="level-card"
                    card.classList.toggle("completed",info.completed)
                    card.innerHTML=`
<div class="icon"></div>
<span class="num">${info.number}</span>
<span class="name">${esc(info.name)}</span>
<span class="date">${esc(info.date)}</span>`
                    card.style.setProperty("--main-color-1",info.card_color)
                    card.style.setProperty("--main-color-2",info.card_color2??info.card_color)
                    card.style.setProperty("--main-background",info.card_background??"")
                    card.style.setProperty("--main-icon",info.card_icon?`url(${info.card_icon})`:"")
                    card.onclick=(e)=>{
                        e.stopPropagation()
                        if(i===level)open(card,info)
                        else focus(i)
                    }
                    track.appendChild(card)

                    const dot=document.createElement("button")
                    dot.style.setProperty("--main-color-1",info.card_color)
                    dot.style.setProperty("--main-color-2",info.card_color2??info.card_color)
                    dot.className="dot"
                    dot.onclick=()=>focus(i)
                    dots.appendChild(dot)
                })
                update()
            }

            chapters.forEach((c,i)=>{
                const button=document.createElement("button")
                button.className="btn-blue-adv group"
                button.innerHTML=`<span class="num">${i+1}</span><span>${esc(c.name)}</span>`
                button.onclick=()=>{
                    scene.app.menu.app.sounds.play(scene.app.menu.sounds.click)
                    select_chapter(i)
                }
                groups.appendChild(button)
            })
            for(const b of arrows)b.onclick=()=>focus(level+Number(b.dataset.dir))
            let wheel_lock=0
            track.addEventListener("wheel",(e)=>{
                e.preventDefault()
                if(performance.now()<wheel_lock)return
                wheel_lock=performance.now()+120
                focus(level+Math.sign(e.deltaY||e.deltaX))
            },{passive:false})
            section.addEventListener("click",(e)=>{
                if(open_card&&!details.contains(e.target as Node))close()
            })
            select_chapter(0)
            if(!chapters.length)track.innerHTML=`<div class="mp-empty">${esc(scene.app.menu.app.translation.get("menu.play.no-levels"))}</div>`

            return {
                on_open:update,
                on_key(e){
                    if(e.key==="Escape"&&open_card)close()
                    else if(e.key==="Enter"&&!open_card&&track.children[level])(track.children[level] as HTMLElement).click()
                    else if(e.key==="ArrowLeft")focus(level-1)
                    else if(e.key==="ArrowRight")focus(level+1)
                    else if(e.key==="ArrowUp")select_chapter(chapter-1)
                    else if(e.key==="ArrowDown")select_chapter(chapter+1)
                    else return false
                    return true
                }
            }
        }
    },
        {
        id:"custom",
        size:"extra",
        color:"blue",
        regenerate:true,
        generate(scene,section){
            const app=scene.app.menu.app
            const api=app.api_public
            let popup_from:HTMLElement|undefined
            let kind:"local"|"room"="local"

            section.innerHTML=`
<div class="mp-card">
    <h3 class="span-text-base">${esc(app.translation.get("menu.play.local-session"))}</h3>
    <p>${esc(app.translation.get("menu.play.local-session-desc"))}</p>
    <div class="mp-row"><button class="btn-green open-local">${esc(app.translation.get("menu.play.start"))}</button></div>
</div>
<div class="mp-card room-card">
    <h3 class="span-text-base">${esc(app.translation.get("menu.play.custom-room"))}</h3>
    <p>${esc(app.translation.get("menu.play.custom-room-desc"))}</p>
    ${api?`
    <div class="mp-row"><button class="btn-blue create-room">${esc(app.translation.get("menu.play.create-room"))}</button></div>
    <div class="mp-row">
        <input class="text-input-blue room-code" maxlength="6" placeholder="${esc(app.translation.get("menu.play.room-code"))}">
        <button class="btn-green join-room">${esc(app.translation.get("menu.play.join"))}</button>
    </div>
    <span class="error room-error"></span>`:`
    <div class="mp-empty"><span class="status">${esc(app.translation.get("menu.play.status-offline"))}</span>${esc(app.translation.get("menu.play.room-offline"))}</div>`}
</div>
<div class="mp-popup menu-panel-blue">
    <button class="btn-red close">X</button>
    <h2 class="span-text-base title"></h2>
    <div class="mp-row room-info">
        <span class="mp-muted">${esc(app.translation.get("menu.play.room-code"))}</span>
        <button class="btn-blue code"></button>
        <div class="toggles">
            <label class="locked"><input type="checkbox"><span>${esc(app.translation.get("menu.play.locked"))}</span></label>
            <!--<label class="request"><input type="checkbox"><span>${esc(app.translation.get("menu.play.request"))}</span></label>-->
            <label class="p2p"><input type="checkbox"><span>${esc(app.translation.get("menu.play.p2p"))}</span></label>
        </div>
    </div>
    <div class="players mp-card">
        <h3 class="span-text-base">${esc(app.translation.get("menu.play.players"))}</h3>
        <div class="mp-list"></div>
    </div>
    <details class="advanced mp-card">
        <summary class="span-text-base">${esc(app.translation.get("menu.play.advanced-settings"))}</summary>
        <textarea class="text-input-blue" spellcheck="false"></textarea>
        <span class="error"></span>
    </details>
    <button class="btn-green mp-play-btn">${esc(app.translation.get("menu.play.start"))}</button>
</div>`
            const popup=section.querySelector(".mp-popup") as HTMLDivElement
            const title=popup.querySelector(".title") as HTMLHeadingElement
            const btn_code=popup.querySelector(".code") as HTMLButtonElement
            const p2p=popup.querySelector(".p2p input") as HTMLInputElement
            const locked=popup.querySelector(".locked input") as HTMLInputElement
            //const request=popup.querySelector(".request input") as HTMLInputElement
            const list=popup.querySelector(".players .mp-list") as HTMLDivElement
            const textarea=popup.querySelector("textarea") as HTMLTextAreaElement
            const error=popup.querySelector(".advanced .error") as HTMLSpanElement
            const btn_play=popup.querySelector(".mp-play-btn") as HTMLButtonElement
            const room_error=section.querySelector(".room-error") as HTMLSpanElement|null
            const room_buttons=[...section.querySelectorAll<HTMLButtonElement>(".create-room,.join-room")]

            let code=""

            const validate=():boolean=>{
                let valid=false
                try{
                    const cfg=parseJSONC(textarea.value)
                    if(typeof cfg==="object"&&cfg&&typeof cfg.mode==="string"&&(cfg.settings===undefined||(typeof cfg.settings==="object"&&cfg.settings&&!Array.isArray(cfg.settings)))){
                        custom_config.mode=cfg.mode
                        custom_config.settings=cfg.settings??{}
                        valid=true
                    }
                }catch{
                    valid=false
                }
                error.textContent=valid?"":app.translation.get("menu.play.invalid-settings")
                btn_play.disabled=!valid
                return valid
            }
            const render_players=(snapshot?:RoomSnapshot)=>{
                code=snapshot?.code??""
                const players:{id:string,name:string,badge?:string}[]=kind==="room"?snapshot?.players??[]:[{
                    id:"self",
                    name:app.save.settings.get_var("loadout_name")||"Player",
                    badge:app.save.settings.get_var("loadout_badge")||undefined,
                }]
                const leader=kind==="room"?snapshot?.leader??0:0
                const self=kind==="room"?snapshot?.self??0:0
                const host=kind==="room"?snapshot?.host??0:0
                const is_leader=self===leader
                popup.classList.toggle("no-owner",kind!=="local"&&!is_leader)
                list.replaceChildren()
                players.forEach((p,i)=>{
                    const badge=p.badge?app.resources.get_frame(p.badge)?.url:undefined
                    list.appendChild(list_item(scene,`
${badge?`<img class="badge" src="${esc(badge)}">`:""}
<span class="name">${esc(p.name||GameConstants.player.defaultName)}</span>
${i===self?`<span class="tag">${esc(app.translation.get("menu.play.you"))}</span>`:""}
${kind==="room"&&i===leader?`<span class="tag leader">${esc(app.translation.get("menu.play.leader"))}</span>`:""}
${kind==="room"&&snapshot?.p2p&&i===host?`<span class="tag host">${esc(app.translation.get("menu.play.host"))}</span>`:""}`,kind==="room"&&is_leader&&i!==leader?[{
                        text:app.translation.get("menu.play.kick"),
                        color:"red",
                        on_click:()=>app.room?.send?.({type:"kick",id:p.id}),
                    }]:[]))
                })
                if(kind==="room"){
                    btn_code.textContent=snapshot?.code??""
                    p2p.checked=!!snapshot?.p2p
                    p2p.disabled=!is_leader
                    locked.checked=!!snapshot?.locked
                    locked.disabled=!is_leader
                    //request.checked=!!snapshot?.request
                    //request.disabled=!is_leader
                    textarea.readOnly=!is_leader
                }else{
                    textarea.readOnly=false
                }
            }
            const close=()=>{
                if(!popup_from)return
                code=""
                app.sounds.play((scene.app.menu.sounds as Record<string,Sound>)["card_close_"+random.int(1,2)])
                const from=popup_from
                popup_from=undefined
                section.classList.remove("details-open")
                if(kind==="room"){
                    app.room?.close?.()
                    app.room=undefined
                }
                const a=from.getBoundingClientRect()
                const b=popup.getBoundingClientRect()
                popup.animate([
                    {transform:"none",opacity:1},
                    {transform:`translate(${a.left-b.left}px,${a.top-b.top}px) scale(${a.width/b.width},${a.height/b.height})`,opacity:0},
                ],{duration:220,easing:"ease-in"}).finished.then(()=>{
                    if(!popup_from)popup.classList.remove("open")
                }).catch(()=>popup.classList.remove("open"))
            }
            const open=(from:HTMLElement,k:"local"|"room",s?:RoomSnapshot)=>{
                app.sounds.play((scene.app.menu.sounds as Record<string,Sound>)["card_open_"+random.int(1,2)])
                kind=k
                popup_from=from
                code=s?.code??""
                popup.classList.toggle("room",k==="room")
                title.textContent=app.translation.get(k==="room"?"menu.play.custom-room":"menu.play.local-session")
                textarea.value=JSON.stringify(custom_config,null,4)
                validate()
                render_players(s)
                popup.classList.add("open")
                section.classList.add("details-open")
                const a=from.getBoundingClientRect()
                const b=popup.getBoundingClientRect()
                popup.animate([
                    {transform:`translate(${a.left-b.left}px,${a.top-b.top}px) scale(${a.width/b.width},${a.height/b.height})`,opacity:0.5},
                    {transform:"none",opacity:1},
                ],{duration:300,easing:"ease"})
            }

            const bind=(room:RoomClient)=>{
                room.on_snapshot=(s)=>{
                    if(popup_from&&kind==="room")render_players(s)
                    else open(section.querySelector(".room-card") as HTMLElement,"room",s)
                }
                room.on_close=(had_snapshot)=>{
                    for(const b of room_buttons)b.disabled=false
                    if(room_error)room_error.textContent=app.translation.get(had_snapshot?"menu.play.room-disconnected":"menu.play.room-failed")
                    if(popup_from&&kind==="room")close()
                }
                room.on_error=(e)=>{
                    console.error(e)
                    if(room_error)room_error.textContent=app.translation.get("menu.play.p2p-failed")
                }
            }
            const connect=(path:"create"|"join",code?:string)=>{
                if(app.room)return
                if(room_error)room_error.textContent=""
                for(const b of room_buttons)b.disabled=true
                app.room=new RoomClient(app,path,code)
                bind(app.room)
            }

            ;(section.querySelector(".open-local") as HTMLButtonElement).onclick=(e)=>{
                e.stopPropagation()
                app.sounds.play(scene.app.menu.sounds.click)
                open((e.currentTarget as HTMLElement).closest(".mp-card") as HTMLElement,"local")
            }
            const create=section.querySelector(".create-room") as HTMLButtonElement|null
            if(create)create.onclick=()=>{
                app.sounds.play(scene.app.menu.sounds.click)
                connect("create")
            }
            const code_input=section.querySelector(".room-code") as HTMLInputElement|null
            const join=section.querySelector(".join-room") as HTMLButtonElement|null
            if(join&&code_input){
                code_input.oninput=()=>code_input.value=code_input.value.toUpperCase().replace(/[^A-Z0-9]/g,"")
                code_input.onkeydown=(e)=>{
                    if(e.key==="Enter")join.click()
                }
                join.onclick=()=>{
                    app.sounds.play(scene.app.menu.sounds.click)
                    if(code_input.value.length!==6){
                        if(room_error)room_error.textContent=app.translation.get("menu.play.room-failed")
                        return
                    }
                    connect("join",code_input.value)
                }
            }
            btn_code.onclick=()=>{
                if(!code)return
                navigator.clipboard?.writeText?.(code)
                app.sounds.play(scene.app.menu.sounds.click)
            }
            p2p.onchange=()=>app.room?.set_p2p?.(p2p.checked)
            locked.onchange=()=>app.room?.set_locked?.(locked.checked)
            //request.onchange=()=>app.room?.set_request?.(request.checked)
            ;(popup.querySelector(".close") as HTMLButtonElement).onclick=()=>{
                app.sounds.play(scene.app.menu.sounds.click)
                close()
            }
            textarea.oninput=validate
            textarea.onkeydown=(e)=>{
                if(e.key!=="Tab"||textarea.readOnly)return
                e.preventDefault()
                textarea.setRangeText("    ",textarea.selectionStart,textarea.selectionEnd,"end")
                validate()
            }
            btn_play.onclick=async()=>{
                if(!validate())return
                app.sounds.play(scene.app.menu.sounds.click)
                const settings={mode:custom_config.mode,settings:custom_config.settings}
                if(kind==="local"){
                    app.scene=app.loading_scene
                    await app.play("worker",{config:settings})
                }else if(kind==="room"){
                    app.room?.play?.(settings)
                }
            }
            if(app.room){
                bind(app.room)
                for(const b of room_buttons)b.disabled=true
                if(app.room.snapshot)app.room.on_snapshot?.(app.room.snapshot)
            }
        }
    },
    {
        id:"editor",
        size:"small",
        color:"blue",
        generate(scene,section){
            section.innerHTML=`
<h2 class="span-text-base text-title">${esc(scene.app.menu.app.translation.get(`menu.play.mode-editor`))}</h2>
<button class="btn-green mp-play-btn">${esc(scene.app.menu.app.translation.get("menu.play.new-map"))}</button>
${is_binary_computer?`
<div class="mp-card">
    <h3 class="span-text-base">${esc(scene.app.menu.app.translation.get("menu.play.maps"))}</h3>
    <div class="mp-list"></div>
</div>
`:""}`
            const open=section.querySelector(".mp-play-btn") as HTMLButtonElement

            if(is_binary){
                open.onclick=async()=>{
                    const name=(await scene.app.menu.popup.popup(input_popup(scene.app.menu.app.translation.get("menu.play.map-name")))) as string
                    scene.app.menu.app.editor_scene.settings_default["name"]=name
                    scene.app.menu.app.editor_scene.clear()
                    scene.app.menu.app.scene=scene.app.menu.app.editor_scene
                }
            }else{
                open.onclick=()=>{
                    scene.app.menu.app.editor_scene.clear()
                    scene.app.menu.app.scene=scene.app.menu.app.editor_scene
                }
            }
            if(!is_binary_computer)return

            const app=scene.app.menu.app
            const popup=scene.app.menu.popup
            const list=section.querySelector(".mp-list") as HTMLDivElement
            const {editor_path,editor_extension}=sources.save
            const path_of=(name:string)=>`${editor_path}/${name}${editor_extension}`
            const text=(id:string,vars:Record<string,string>={})=>app.translation.get(`menu.play.${id}`,vars)

            const ask_name=async(value:string):Promise<string|undefined>=>{
                const name=(await popup.popup<string|undefined>(input_popup(text("map-name"),"",undefined,undefined,value)))?.trim()
                if(!name||name===value)return
                if(/[\\/:*?"<>|]/.test(name)||name.startsWith(".")){
                    await popup.popup(warning_popup(text("map-invalid-name")))
                    return
                }
                if(await app.fs.exist(path_of(name))){
                    await popup.popup(warning_popup(text("map-exists",{name:esc(name)})))
                    return
                }
                return name
            }
            const open_map=async(name:string)=>{
                await app.editor_scene.load(path_of(name))
                app.editor_scene.settings["name"]=name
                app.editor_scene.update_settings_window()
                app.scene=app.editor_scene
            }
            const rename_map=async(name:string)=>{
                const to=await ask_name(name)
                if(!to)return
                await app.fs.write_fileb(path_of(to),await app.fs.read_fileb(path_of(name)))
                await app.fs.remove(path_of(name))
            }
            const copy_map=async(name:string)=>{
                const to=await ask_name(name)
                if(to)await app.fs.write_fileb(path_of(to),await app.fs.read_fileb(path_of(name)))
            }
            const download_map=async(name:string)=>{
                download_file(name+editor_extension,await app.fs.read_fileb(path_of(name)))
            }
            const delete_map=async(name:string)=>{
                if(await popup.popup<boolean>(yes_no_popup(text("map-delete-question",{name:esc(name)}))))await app.fs.remove(path_of(name))
            }

            const update=async()=>{
                const files=await app.fs.exist(editor_path)?await app.fs.list_dir(editor_path):[]
                const maps=files.filter((f)=>f.endsWith(editor_extension)).map((f)=>f.slice(0,-editor_extension.length)).sort((a,b)=>a.localeCompare(b))
                list.replaceChildren(...maps.map((name)=>{
                    const action=(id:string,color:string,func:(name:string)=>Promise<void>):ListItemAction=>({
                        text:text(id),
                        color,
                        on_click:async()=>{
                            try{
                                await func(name)
                            }catch(e){
                                console.error(e)
                                await popup.popup(warning_popup(text("map-error",{name:esc(name)})))
                            }
                            await update()
                        }
                    })
                    return list_item(scene,`<span class="name">${esc(name)}</span>`,[
                        action("map-open","green",open_map),
                        action("map-rename","blue",rename_map),
                        action("map-copy","blue",copy_map),
                        action("map-download","blue",download_map),
                        action("map-delete","red",delete_map),
                    ])
                }))
                if(!maps.length)list.innerHTML=`<div class="mp-empty">${esc(text("no-maps"))}</div>`
            }
            return {on_open:update}
        }
    },
    {
        id:"replay",
        size:"small",
        color:"blue",
        generate(scene,section){
            section.innerHTML=`
<div class="mp-feature">
    <h2 class="span-text-base">${esc(scene.app.menu.app.translation.get("menu.play.mode-replay"))}</h2>
    <p>${esc(scene.app.menu.app.translation.get("menu.play.mode-replay-desc"))}</p>
    <label class="mp-dropzone">
        <input type="file" accept=".replay,.repl,.rpl" hidden>
        <span>${esc(scene.app.menu.app.translation.get("menu.play.drop-replay"))}</span>
        <span class="mp-muted file-name"></span>
    </label>
    <button class="btn-green mp-play-btn">${esc(scene.app.menu.app.translation.get("menu.play.load-replay"))}</button>
</div>
<div class="mp-card">
    <h3 class="span-text-base">${esc(scene.app.menu.app.translation.get("menu.play.recent-replays"))}</h3>
    <div class="mp-empty">${esc(scene.app.menu.app.translation.get("menu.play.no-replays"))}</div>
</div>`
            const input=section.querySelector("input[type=file]") as HTMLInputElement
            const name=section.querySelector(".file-name") as HTMLElement
            input.onchange=()=>name.textContent=input.files?.[0]?.name??""
        }
    },
]

export class MenuPlayScene extends MenuSubScene{
    gel!:BaseGEL
    element:HTMLDivElement=document.createElement("div")

    root:HTMLDivElement=document.createElement("div")
    header!:HTMLHeadingElement
    modes:Record<string,{def:PlayModeDef,button:HTMLButtonElement,section:HTMLElement,view?:PlayModeView}>={}
    mode:string="online"

    campaign:CampaignInfo={chapters:[]}

    key_listener=(e:KeyboardEvent)=>{
        const tag=(e.target as HTMLElement)?.tagName
        if((tag==="INPUT"||tag==="TEXTAREA")&&e.key!=="Escape")return
        if(this.modes[this.mode]?.view?.on_key?.(e))e.preventDefault()
    }

    override async on_init(){
        this.gel=new BaseGEL()
        this.gel.__owner=this.app.menu
        /*this.background=new CBackgrounds(backgrounds.smoke_2,this.element)
        this.gel.add_component(this.background)*/

        this.campaign=await load_campaign_info(this.app.menu)
        this.build()
    }
    override on_set(){
        this.app.menu.element.appendChild(this.element)
        addEventListener("keydown",this.key_listener)
        for(const id in this.modes){
            if(this.modes[id].def.regenerate)this.generate(id)
        }
        ShowElement(this.app.menu.app.renderer.canvas)
        this.select_mode(this.mode)
        this.root.animate([{transform:"translate(-20%,0%)"},{transform:"none"},],{duration:3000,easing:"ease-out"})
        this.header.querySelector(".span-text-base")!.animate([{transform:"translate(-30%,0%)"},{transform:"none"},],{duration:4000,easing:"ease-out"})
    }
    override on_unset(){
        removeEventListener("keydown",this.key_listener)
        this.element.remove()
    }
    override on_after_set(){
    }

    build(){
        this.element.id="menu-play-container"
        this.root.id="menu-play"
        this.root.innerHTML=`
<header class="header">
    <h1 class="span-text-base">${esc(this.app.menu.app.translation.get("menu.options.play"))}</h1>
    <button class="btn-red back">X</button>
</header>
<div class="body">
    <nav class="modes"><div class="small-modes"></div></nav>
    <main class="content menu-panel-blue"></main>
</div>`
        this.header=this.root.querySelector("header") as HTMLHeadingElement

        ;(this.header.querySelector(".back") as HTMLButtonElement).onclick=()=>this.app.menu.sub.transition(this.app.menu.main_scene)
        const nav=this.root.querySelector(".modes") as HTMLElement
        const small=this.root.querySelector(".small-modes") as HTMLDivElement
        const content=this.root.querySelector(".content") as HTMLElement

        for(const def of play_modes){
            const button=document.createElement("button")
            button.className=`btn-${def.color}-adv mode ${def.size}`
            button.innerHTML=`<span class="title">${esc(this.app.menu.app.translation.get(`menu.play.mode-${def.id}`))}</span>`
            button.onclick=()=>{
                this.select_mode(def.id)
                this.app.menu.app.sounds.play(this.app.menu.sounds.click)
            }
            if(def.size==="small")small.appendChild(button)
            else nav.insertBefore(button,small)

            const section=document.createElement("section")
            section.className=`mp-section mp-section-${def.id}`
            content.appendChild(section)

            this.modes[def.id]={def,button,section}
            this.generate(def.id)
        }
        if(!small.children.length)small.remove()

        this.root.addEventListener("click",(e)=>{
            const goto=(e.target as HTMLElement).closest("[data-goto]") as HTMLElement|null
            if(goto)this.select_mode(goto.dataset.goto!)
        })
        this.element.appendChild(this.root)
    }
    generate(id:string){
        const mode=this.modes[id]
        mode.view=mode.def.generate(this,mode.section,mode.button)??undefined
    }
    select_mode(id:string){
        if(!this.modes[id])id=play_modes[0].id
        this.mode=id
        for(const m in this.modes){
            this.modes[m].button.classList.toggle("active",m===id)
            this.modes[m].section.classList.toggle("active",m===id)
        }
        this.modes[id].view?.on_open?.()
    }
}
