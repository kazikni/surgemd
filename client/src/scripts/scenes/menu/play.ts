import { BaseGEL, matrix4, parseJSONC, random, v2 } from "common/engine/core.ts";
import { type MenuScene } from "./scene.ts";
import { MenuSubScene } from "./subscenes.ts";
import { Context2D, GL2D_CosmicBatchArgs, GL2D_CosmicBatchAttr, GLMaterial, HideElement, ShowElement, Sound, WebglRenderer } from "common/engine/web.ts";
import { api_server } from "../../main/config.ts";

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
}
export interface CampaignInfo{
    chapters:{name:string,levels:CampaignLevelInfo[]}[]
}
export interface RoomSnapshot{
    type:"snapshot"
    code:string
    locked:boolean
    p2p:boolean
    leader:number
    self:number
    players:{id:string,name:string,badge?:string}[]
}
let room_socket:WebSocket|undefined

export async function load_campaign_info(menu:MenuScene,path:string="scripts/campaign"):Promise<CampaignInfo>{
    const info:CampaignInfo={chapters:[]}
    try{
        const main=parseJSONC(await menu.app.fs.read_file(path+"/main.jsonc"))
        let number=1
        for(const [c,chapter] of ((main.charpters??[]) as {name?:string,levels?:string[]}[]).entries()){
            const name=chapter.name??`${c+1}`
            const levels:CampaignLevelInfo[]=[]
            for(const level_path of chapter.levels??[]){
                let meta:Record<string,any>={}
                try{
                    meta=parseJSONC(await menu.app.fs.read_file(`${path}/${level_path}/level.jsonc`)).meta??{}
                }catch{
                    meta={}
                }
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
            button.classList.toggle("btn-green-adv",!!api)
            button.classList.toggle("btn-orange-adv",!api)
            button.querySelector(".status")?.remove()
            if(!api){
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
            let snapshot:RoomSnapshot|undefined
            room_socket?.close()
            room_socket=undefined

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
        <label class="p2p"><input type="checkbox"><span>${esc(app.translation.get("menu.play.p2p"))}</span></label>
    </div>
    <div class="players mp-card">
        <h3 class="span-text-base">${esc(app.translation.get("menu.play.players"))}</h3>
        <div class="list"></div>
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
            const list=popup.querySelector(".players .list") as HTMLDivElement
            const textarea=popup.querySelector("textarea") as HTMLTextAreaElement
            const error=popup.querySelector(".advanced .error") as HTMLSpanElement
            const btn_play=popup.querySelector(".mp-play-btn") as HTMLButtonElement
            const room_error=section.querySelector(".room-error") as HTMLSpanElement|null
            const room_buttons=[...section.querySelectorAll<HTMLButtonElement>(".create-room,.join-room")]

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
            const render_players=()=>{
                const players:{id:string,name:string,badge?:string}[]=kind==="room"?snapshot?.players??[]:[{
                    id:"self",
                    name:app.save.settings.get_var("loadout_name")||"Player",
                    badge:app.save.settings.get_var("loadout_badge")||undefined,
                }]
                const leader=kind==="room"?snapshot?.leader??0:0
                const self=kind==="room"?snapshot?.self??0:0
                const is_leader=self===leader
                popup.classList.toggle("no-owner",kind!=="local"&&!is_leader)
                list.replaceChildren()
                players.forEach((p,i)=>{
                    const row=document.createElement("div")
                    row.className="player"
                    const badge=p.badge?app.resources.get_frame(p.badge)?.url:undefined
                    row.innerHTML=`
${badge?`<img class="badge" src="${esc(badge)}">`:""}
<span class="name">${esc(p.name)}</span>
${i===self?`<span class="tag">${esc(app.translation.get("menu.play.you"))}</span>`:""}
${kind==="room"&&i===leader?`<span class="tag leader">${esc(app.translation.get("menu.play.leader"))}</span>`:""}
${kind==="room"&&snapshot?.p2p&&i===leader?`<span class="tag host">${esc(app.translation.get("menu.play.host"))}</span>`:""}`
                    if(kind==="room"&&is_leader&&i!==leader){
                        const kick=document.createElement("button")
                        kick.className="btn-red kick"
                        kick.textContent=app.translation.get("menu.play.kick")
                        kick.onclick=()=>{
                            app.sounds.play(scene.app.menu.sounds.click)
                            room_socket?.send(JSON.stringify({type:"kick",id:p.id}))
                        }
                        row.appendChild(kick)
                    }
                    list.appendChild(row)
                })
                if(kind==="room"){
                    btn_code.textContent=snapshot?.code??""
                    p2p.checked=!!snapshot?.p2p
                    p2p.disabled=!is_leader
                    textarea.readOnly=!is_leader
                }else{
                    textarea.readOnly=false
                }
            }
            const close=()=>{
                if(!popup_from)return
                app.sounds.play((scene.app.menu.sounds as Record<string,Sound>)["card_close_"+random.int(1,2)])
                const from=popup_from
                popup_from=undefined
                section.classList.remove("details-open")
                if(kind==="room"){
                    const socket=room_socket
                    room_socket=undefined
                    socket?.close()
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
            const open=(from:HTMLElement,k:"local"|"room")=>{
                app.sounds.play((scene.app.menu.sounds as Record<string,Sound>)["card_open_"+random.int(1,2)])
                kind=k
                popup_from=from
                popup.classList.toggle("room",k==="room")
                title.textContent=app.translation.get(k==="room"?"menu.play.custom-room":"menu.play.local-session")
                textarea.value=JSON.stringify(custom_config,null,4)
                validate()
                render_players()
                popup.classList.add("open")
                section.classList.add("details-open")
                const a=from.getBoundingClientRect()
                const b=popup.getBoundingClientRect()
                popup.animate([
                    {transform:`translate(${a.left-b.left}px,${a.top-b.top}px) scale(${a.width/b.width},${a.height/b.height})`,opacity:0.5},
                    {transform:"none",opacity:1},
                ],{duration:300,easing:"ease"})
            }
            const connect=(path:"create"|"join",code?:string)=>{
                if(room_socket)return
                const url=new URL(`${api_server.toString("http")}/rooms/${path}`,location.href)
                url.protocol=url.protocol==="https:"?"wss:":"ws:"
                if(code)url.searchParams.set("code",code)

                const socket=new WebSocket(url)
                room_socket=socket
                snapshot=undefined
                if(room_error)room_error.textContent=""
                for(const b of room_buttons)b.disabled=true

                socket.onopen=()=>{
                    socket.send(JSON.stringify({type:"connect",name:app.save.settings.get_var("loadout_name"),badge:app.save.settings.get_var("loadout_badge")}))
                }
                socket.onmessage=(e)=>{
                    if(room_socket!==socket)return
                    let msg:RoomSnapshot
                    try{
                        msg=JSON.parse(e.data)
                    }catch{
                        return
                    }
                    if(msg.type!=="snapshot")return
                    snapshot=msg
                    if(popup_from&&kind==="room")render_players()
                    else open(section.querySelector(".room-card") as HTMLElement,"room")
                }
                socket.onclose=()=>{
                    for(const b of room_buttons)b.disabled=false
                    if(room_socket!==socket)return
                    room_socket=undefined
                    if(room_error)room_error.textContent=app.translation.get(snapshot?"menu.play.room-disconnected":"menu.play.room-failed")
                    if(popup_from&&kind==="room")close()
                }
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
                if(!snapshot)return
                navigator.clipboard?.writeText(snapshot.code).catch(()=>{})
                app.sounds.play(scene.app.menu.sounds.click)
            }
            p2p.onchange=()=>room_socket?.send(JSON.stringify({type:"set_p2p",value:p2p.checked}))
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
                }else if(kind==="room"&&room_socket&&room_socket.readyState===room_socket.OPEN){
                    if(p2p){
                        app.scene=app.loading_scene
                        await app.play("worker",{config:settings,p2p:true})
                    }
                    room_socket.send(JSON.stringify({"type":"play","settings":settings}))
                }
            }
        }
    },
    {
        id:"editor",
        size:"small",
        color:"blue",
        generate(scene,section){
            section.innerHTML=`
<div class="mp-feature">
    <h2 class="span-text-base">${esc(scene.app.menu.app.translation.get("menu.play.mode-editor"))}</h2>
    <p>${esc(scene.app.menu.app.translation.get("menu.play.mode-editor-desc"))}</p>
    <button class="btn-green mp-play-btn">${esc(scene.app.menu.app.translation.get("menu.play.open-editor"))}</button>
</div>
<div class="mp-card">
    <h3 class="span-text-base">${esc(scene.app.menu.app.translation.get("menu.play.recent-projects"))}</h3>
    <div class="mp-empty">${esc(scene.app.menu.app.translation.get("menu.play.no-projects"))}</div>
</div>`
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
    //background?:CBackgrounds

    root:HTMLDivElement=document.createElement("div")
    header!:HTMLHeadingElement
    modes:Record<string,{def:PlayModeDef,button:HTMLButtonElement,section:HTMLElement,view?:PlayModeView}>={}
    mode:string="online"

    ctx!:Context2D
    cosmic!:GLMaterial<GL2D_CosmicBatchArgs,GL2D_CosmicBatchAttr>

    campaign:CampaignInfo={chapters:[]}

    key_listener=(e:KeyboardEvent)=>{
        const tag=(e.target as HTMLElement)?.tagName
        if((tag==="INPUT"||tag==="TEXTAREA")&&e.key!=="Escape")return
        if(this.modes[this.mode]?.view?.on_key?.(e))e.preventDefault()
    }

    override async on_init(){
        this.gel=new BaseGEL()
        this.gel.__owner=this.app.menu
        this.ctx=this.app.menu.app.renderer.create_context()
        this.cosmic=(this.app.menu.app.renderer as WebglRenderer).factorys2D.cosmic_batch.create({
            speed:2,
            seed:1,
            scale:5,
            drift_x:-0.1,
            drift_y:0.12,

            nebula_scale:1.5,
            nebula_strength:0.32,
            nebula_detail:7,
            nebula_warp:1.4,

            color1:{r:3,g:5,b:22,a:255},
            color2:{r:12,g:14,b:55,a:255},
            color3:{r:18,g:8,b:58,a:255},
            color4:{r:5,g:30,b:58,a:255},

            stars:[
                {
                    quantity:0.22,
                    scale:170,
                    size:0.012,
                    brightness:0.55,
                    move_scale:0.35,
                    color:{r:150,g:175,b:220,a:255}
                },
                {
                    quantity:0.12,
                    scale:90,
                    size:0.018,
                    brightness:0.65,
                    move_scale:0.55,
                    color:{r:170,g:180,b:240,a:255}
                },
                {
                    quantity:0.045,
                    scale:48,
                    size:0.028,
                    brightness:0.85,
                    move_scale:0.8,
                    color:{r:130,g:170,b:255,a:255}
                },
                {
                    quantity:0.012,
                    scale:25,
                    size:0.045,
                    brightness:1.5,
                    move_scale:1.1,
                    color:{r:90,g:220,b:255,a:255}
                },
                {
                    quantity:0.003,
                    scale:15,
                    size:0.075,
                    brightness:4,
                    move_scale:1.5,
                    color:{r:100,g:230,b:255,a:255}
                },
                {
                    quantity:0.001,
                    scale:9,
                    size:0.1,
                    brightness:5,
                    move_scale:1.8,
                    color:{r:170,g:100,b:255,a:255}
                }
            ]
        })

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
        HideElement(this.app.menu.app.renderer.canvas)
    }
    override on_after_set(){
        ShowElement(this.app.menu.app.renderer.canvas)
    }
    override update(dt:number){
        this.app.menu.app.renderer.clear()
        this.app.menu.app.renderer.full_canvas()

        const matrix=matrix4.projection(v2(this.app.menu.app.renderer.canvas.width/100,this.app.menu.app.renderer.canvas.height/100),500)
        this.ctx.material=this.cosmic
        this.ctx.begin_path()
        this.ctx.rect(v2(0,0),v2(30,30))
        this.ctx.fill(matrix)
        this.ctx.render(this.app.menu.app.renderer)
        this.ctx.clear()
    }

    build(){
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

        ;(this.header.querySelector(".back") as HTMLButtonElement).onclick=()=>this.app.menu.sub.transition(this.app.menu.main_scene,"tv")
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
