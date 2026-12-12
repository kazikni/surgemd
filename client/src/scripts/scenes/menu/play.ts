import { BaseGEL, parseJSONC } from "common/engine/core.ts";
import { backgrounds } from "common/scripts/config/background_effect.ts";
import { CBackgrounds } from "./components.ts";
import { type MenuScene } from "./scene.ts";
import { MenuSubScene } from "./subscenes.ts";

export type PlayMenuMode="online"|"campaign"|"custom"|"editor"|"replay"
export type CampaignGroupBy="chapter"|"character"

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
    character:string
    completed:boolean
}
export interface CampaignInfo{
    name:string
    chapters:{name:string,levels:CampaignLevelInfo[]}[]
    levels:CampaignLevelInfo[]
}

export async function load_campaign_info(menu:MenuScene,path:string="scripts/campaign"):Promise<CampaignInfo>{
    const info:CampaignInfo={name:"SurgeMD",chapters:[],levels:[]}
    try{
        const main=parseJSONC(await menu.app.fs.read_file(path+"/main.jsonc"))
        if(main.name)info.name=main.name
        const chapters=(main.charpters??main.chapters??[]) as {name?:string,levels?:string[]}[]
        for(let c=0;c<chapters.length;c++){
            const chapter={name:chapters[c].name??`${c+1}`,levels:[] as CampaignLevelInfo[]}
            for(const level_path of chapters[c].levels??[]){
                let meta:Record<string,string>={}
                try{
                    meta=parseJSONC(await menu.app.fs.read_file(`${path}/${level_path}/level.jsonc`)).meta??{}
                }catch{
                    meta={}
                }
                const level:CampaignLevelInfo={
                    path:`${path}/${level_path}`,
                    chapter:c,
                    chapter_name:chapter.name,
                    number:info.levels.length+1,
                    name:meta.name??level_path.split("/").pop()??level_path,
                    description:meta.description??"",
                    location:meta.location??"",
                    date:meta.date??"",
                    difficulty:meta.dificulty??meta.difficulty??"",
                    character:meta.character??"",
                    completed:false,
                }
                chapter.levels.push(level)
                info.levels.push(level)
            }
            info.chapters.push(chapter)
        }
    }catch(e){
        console.error(e)
    }
    return info
}

function esc(text:string|number):string{
    return String(text).replace(/[&<>"']/g,(c)=>`&#${c.charCodeAt(0)};`)
}

const play_modes:{id:PlayMenuMode,color:string,size:string}[]=[
    {id:"online",size:"primary",color:"green"},
    {id:"campaign",size:"secondary",color:"blue"},
    {id:"custom",size:"extra",color:"blue"},
    {id:"editor",size:"small",color:"blue"},
    {id:"replay",size:"small",color:"blue"},
]

export class MenuPlayScene extends MenuSubScene{
    gel!:BaseGEL
    element:HTMLDivElement=document.createElement("div")
    background?:CBackgrounds

    root:HTMLDivElement=document.createElement("div")
    content!:HTMLElement
    mode_buttons:Partial<Record<PlayMenuMode,HTMLButtonElement>>={}
    sections:Partial<Record<PlayMenuMode,HTMLElement>>={}

    mode:PlayMenuMode="online"
    online_mode:number=0

    campaign:CampaignInfo={name:"",chapters:[],levels:[]}
    campaign_finished:boolean=false
    group_by:CampaignGroupBy="chapter"
    group:number=0
    level:number=0

    key_listener=(e:KeyboardEvent)=>{
        if(this.mode!=="campaign"||(e.target as HTMLElement)?.tagName==="INPUT")return
        if(e.key==="ArrowLeft")this.focus_level(this.level-1)
        else if(e.key==="ArrowRight")this.focus_level(this.level+1)
        else if(e.key==="ArrowUp")this.select_group(this.group-1)
        else if(e.key==="ArrowDown")this.select_group(this.group+1)
        else return
        e.preventDefault()
    }

    constructor(){
        super()
    }

    override async on_init(){
        this.gel=new BaseGEL()
        this.gel.__owner=this.app.menu

        this.background=new CBackgrounds(backgrounds.smoke_2,this.element)
        this.gel.add_component(this.background)

        this.campaign=await load_campaign_info(this.app.menu)
        this.build()
    }
    override on_set(){
        this.app.menu.element.appendChild(this.element)
        this.render_online()
        this.select_mode(this.mode)
        addEventListener("keydown",this.key_listener)
    }
    override on_unset(){
        removeEventListener("keydown",this.key_listener)
        this.element.remove()
    }

    build(){
        this.root.id="menu-play"
        this.root.innerHTML=`
<header class="mp-header">
    <h1 class="span-text-base">${esc(this.app.menu.app.translation.get("menu.options.play"))}</h1>
    <button class="btn-red mp-back">X</button>
</header>
<div class="mp-body">
    <nav class="mp-modes"><div class="mp-mode-row"></div></nav>
    <main class="mp-content menu-panel-blue"></main>
</div>`
        ;(this.root.querySelector(".mp-back") as HTMLButtonElement).onclick=()=>this.app.menu.sub.transition(this.app.menu.main_scene)
        this.content=this.root.querySelector(".mp-content") as HTMLElement

        const nav=this.root.querySelector(".mp-modes") as HTMLElement
        const row=nav.querySelector(".mp-mode-row") as HTMLDivElement
        for(const m of play_modes){
            const button=document.createElement("button")
            button.className=`btn-${m.color}-adv mp-mode ${m.size}`
            button.innerHTML=`
<span class="mp-mode-title">${esc(this.app.menu.app.translation.get(`menu.play.mode-${m.id}`))}</span>
${m.id==="online"?`<span class="status"></span>`:""}`
            button.onclick=()=>this.select_mode(m.id)
            if(m.size==="small")row.appendChild(button)
            else nav.insertBefore(button,row)
            this.mode_buttons[m.id]=button

            const section=document.createElement("section")
            section.className=`mp-section mp-section-${m.id}`
            this.content.appendChild(section)
            this.sections[m.id]=section
        }

        this.build_campaign()
        this.build_custom()
        this.build_editor()
        this.build_replay()

        this.root.addEventListener("click",(e)=>{
            const goto=(e.target as HTMLElement).closest("[data-goto]") as HTMLElement|null
            if(goto)this.select_mode(goto.dataset.goto as PlayMenuMode)
        })
        this.element.appendChild(this.root)
    }

    select_mode(mode:PlayMenuMode){
        this.mode=mode
        for(const id in this.mode_buttons){
            this.mode_buttons[id as PlayMenuMode]!.classList.toggle("active",id===mode)
            this.sections[id as PlayMenuMode]!.classList.toggle("active",id===mode)
        }
        if(mode==="campaign")this.render_carousel()
    }

    render_online(){
        const section=this.sections.online
        if(!section)return
        const api=this.app.menu.app.api_public
        const status=this.mode_buttons.online?.querySelector(".status") as HTMLSpanElement
        if(api){
            status.remove()
        }else{
            status.textContent=this.app.menu.app.translation.get("menu.play.status-offline")
            status.classList.toggle("offline",true)
            this.mode_buttons.online?.classList.toggle("btn-green-adv",false)
            this.mode_buttons.online?.classList.toggle("btn-orange-adv",true)
        }

        if(!api){
            section.innerHTML=`
<div class="mp-unavailable">
    <div class="mp-unavailable-icon">!</div>
    <h2 class="span-text-base">${esc(this.app.menu.app.translation.get("menu.play.unavailable"))}</h2>
    <p>${esc(this.app.menu.app.translation.get("menu.play.unavailable-desc"))}</p>
    <div class="mp-row">
        <button class="btn-blue" data-goto="campaign">${esc(this.app.menu.app.translation.get("menu.play.mode-campaign"))}</button>
        <button class="btn-blue" data-goto="custom">${esc(this.app.menu.app.translation.get("menu.play.mode-custom"))}</button>
    </div>
</div>`
            return
        }

        const modes:{name:string,group:string}[]=[]
        for(const option of api.play_options??[]){
            for(const config of option.content??[]){
                modes.push({
                    name:this.app.menu.app.translation.get(option.tname??"",{},option.name??config.name??config.mode),
                    group:this.app.menu.app.translation.get("modes.group_size."+(config.settings?.group_size??1)),
                })
            }
        }
        if(this.online_mode>=modes.length)this.online_mode=0
        section.innerHTML=`
<h2 class="section-title span-text-base">${esc(this.app.menu.app.translation.get("menu.play.select-mode"))}</h2>
<div class="online-modes">
    ${modes.length?"":`<div class="mp-empty">${esc(this.app.menu.app.translation.get("menu.play.no-modes"))}</div>`}
</div>
<div class="online-footer">
    <button class="btn-green mp-play-btn">${esc(this.app.menu.app.translation.get("menu.play.start"))}</button>
</div>`
        const list=section.querySelector(".online-modes") as HTMLDivElement
        modes.forEach((m,i)=>{
            const card=document.createElement("button")
            card.className="btn-green-adv online-mode"
            card.classList.toggle("active",i===this.online_mode)
            card.innerHTML=`<span class="mp-online-mode-name">${esc(m.name)}</span><span class="mp-muted">${esc(m.group)}</span>`
            card.onclick=()=>{
                this.online_mode=i
                for(const c of list.children)c.classList.toggle("active",c===card)
            }
            list.appendChild(card)
        })
    }

    campaign_groups():{name:string,levels:CampaignLevelInfo[]}[]{
        if(this.group_by==="chapter")return this.campaign.chapters
        const groups=new Map<string,CampaignLevelInfo[]>()
        for(const level of this.campaign.levels){
            const key=level.character||"?"
            if(!groups.has(key))groups.set(key,[])
            groups.get(key)!.push(level)
        }
        return [...groups].map(([name,levels])=>({name,levels}))
    }
    build_campaign(){
        const section=this.sections.campaign!
        section.innerHTML=`
<div class="header">
    <div>
        <h2 class="span-text-base text-title">${esc(this.campaign.name)}</h2>
    </div>
    <div class="mp-row">
        <button class="btn-green">${esc(this.app.menu.app.translation.get("menu.play.continue"))}</button>
        <button class="btn-blue">${esc(this.app.menu.app.translation.get("menu.play.new-game"))}</button>
    </div>
</div>
<div class="groups"></div>
<div class="carousel">
    <button class="btn-blue arrow" data-dir="-1">&#9664;</button>
    <div class="track"></div>
    <button class="btn-blue arrow" data-dir="1">&#9654;</button>
</div>
<div class="dots"></div>`

        for(const b of section.querySelectorAll<HTMLButtonElement>("[data-group-by]")){
            b.onclick=()=>{
                this.group_by=b.dataset.groupBy as CampaignGroupBy
                this.group=0
                this.level=0
                this.render_groups()
            }
        }
        for(const b of section.querySelectorAll<HTMLButtonElement>(".arrow")){
            b.onclick=()=>this.focus_level(this.level+Number(b.dataset.dir))
        }
        const track=section.querySelector(".track") as HTMLDivElement
        let wheel_lock=0
        track.addEventListener("wheel",(e)=>{
            e.preventDefault()
            const now=performance.now()
            if(now<wheel_lock)return
            wheel_lock=now+120
            this.focus_level(this.level+Math.sign(e.deltaY||e.deltaX))
        },{passive:false})
        this.render_groups()
    }
    render_groups(){
        const section=this.sections.campaign!
        for(const b of section.querySelectorAll<HTMLButtonElement>("[data-group-by]")){
            b.classList.toggle("active",b.dataset.groupBy===this.group_by)
        }
        const list=section.querySelector(".groups") as HTMLDivElement
        list.replaceChildren()
        this.campaign_groups().forEach((g,i)=>{
            const button=document.createElement("button")
            button.className="btn-base-adv group"
            button.innerHTML=`<span class="mp-group-num">${i+1}</span><span class="mp-group-name">${esc(g.name)}</span>`
            button.onclick=()=>this.select_group(i)
            list.appendChild(button)
        })
        this.select_group(this.group)
    }
    select_group(index:number){
        const groups=this.campaign_groups()
        if(!groups.length){
            this.render_carousel()
            return
        }
        index=Math.max(0,Math.min(index,groups.length-1))
        if(index!==this.group)this.level=0
        this.group=index
        const list=this.sections.campaign!.querySelector(".groups") as HTMLDivElement
        ;[...list.children].forEach((c,i)=>c.classList.toggle("active",i===index))
        ;(list.children[index] as HTMLElement|undefined)?.scrollIntoView({block:"nearest",inline:"nearest"})

        const track=this.sections.campaign!.querySelector(".track") as HTMLDivElement
        const dots=this.sections.campaign!.querySelector(".dots") as HTMLDivElement
        track.replaceChildren()
        dots.replaceChildren()
        groups[index].levels.forEach((level,i)=>{
            const card=document.createElement("div")
            card.className="level-card"
            card.classList.toggle("completed",level.completed)
            card.innerHTML=`
<span class="num">${level.number}</span>
<span class="name">${esc(level.name)}</span>
<span class="date">${esc(level.date)}</span>`
            card.onclick=()=>this.focus_level(i)
            track.appendChild(card)

            const dot=document.createElement("button")
            dot.className="dot"
            dot.onclick=()=>this.focus_level(i)
            dots.appendChild(dot)
        })
        this.focus_level(this.level)
    }
    focus_level(index:number){
        const group=this.campaign_groups()[this.group]
        if(!group?.levels.length){
            this.render_carousel()
            return
        }
        this.level=Math.max(0,Math.min(index,group.levels.length-1))
        this.render_carousel()
    }
    render_carousel(){
        const section=this.sections.campaign
        if(!section)return
        const track=section.querySelector(".track") as HTMLDivElement
        const dots=section.querySelector(".dots") as HTMLDivElement
        const group=this.campaign_groups()[this.group]
        const levels=group?.levels??[]

        ;[...track.children].forEach((card,i)=>{
            const d=i-this.level
            const a=Math.abs(d)
            const el=card as HTMLElement
            el.style.setProperty("--d",String(d))
            el.style.setProperty("--a",String(a))
            el.style.zIndex=String(10-a)
            el.style.opacity=a>2?"0":String(1-a*0.3)
            el.style.pointerEvents=a>2?"none":""
            el.classList.toggle("focused",d===0)
        })
        ;[...dots.children].forEach((dot,i)=>dot.classList.toggle("active",i===this.level))
        for(const b of section.querySelectorAll<HTMLButtonElement>(".arrow")){
            const dir=Number(b.dataset.dir)
            b.disabled=dir<0?this.level<=0:this.level>=levels.length-1
        }
    }

    build_custom(){
        this.sections.custom!.innerHTML=`
<div class="mp-custom">
    <div class="mp-col">
        <div class="mp-card">
            <h3 class="span-text-base">${esc(this.app.menu.app.translation.get("menu.play.local-session"))}</h3>
            <p>${esc(this.app.menu.app.translation.get("menu.play.local-session-desc"))}</p>
            <div class="mp-row"><button class="btn-green">${esc(this.app.menu.app.translation.get("menu.play.start"))}</button></div>
        </div>
        <div class="mp-card">
            <h3 class="span-text-base">${esc(this.app.menu.app.translation.get("menu.play.custom-room"))}</h3>
            <p>${esc(this.app.menu.app.translation.get("menu.play.custom-room-desc"))}</p>
            <div class="mp-row">
                <button class="btn-blue">${esc(this.app.menu.app.translation.get("menu.play.create-p2p"))}</button>
                <button class="btn-blue">${esc(this.app.menu.app.translation.get("menu.play.create-online"))}</button>
            </div>
            <div class="mp-row">
                <input class="text-input-blue" placeholder="${esc(this.app.menu.app.translation.get("menu.play.room-code"))}">
                <button class="btn-green">${esc(this.app.menu.app.translation.get("menu.play.join"))}</button>
            </div>
        </div>
        <div class="mp-card">
            <h3 class="span-text-base">${esc(this.app.menu.app.translation.get("menu.play.editor-maps"))}</h3>
            <p>${esc(this.app.menu.app.translation.get("menu.play.editor-maps-desc"))}</p>
            <div class="mp-empty">${esc(this.app.menu.app.translation.get("menu.play.no-editor-maps"))}</div>
        </div>
    </div>
</div>`
    }
    build_editor(){
        this.sections.editor!.innerHTML=`
<div class="mp-feature">
    <h2 class="span-text-base">${esc(this.app.menu.app.translation.get("menu.play.mode-editor"))}</h2>
    <p>${esc(this.app.menu.app.translation.get("menu.play.mode-editor-desc"))}</p>
    <button class="btn-green mp-play-btn">${esc(this.app.menu.app.translation.get("menu.play.open-editor"))}</button>
</div>
<div class="mp-card">
    <h3 class="span-text-base">${esc(this.app.menu.app.translation.get("menu.play.recent-projects"))}</h3>
    <div class="mp-empty">${esc(this.app.menu.app.translation.get("menu.play.no-projects"))}</div>
</div>`
    }
    build_replay(){
        this.sections.replay!.innerHTML=`
<div class="mp-feature">
    <h2 class="span-text-base">${esc(this.app.menu.app.translation.get("menu.play.mode-replay"))}</h2>
    <p>${esc(this.app.menu.app.translation.get("menu.play.mode-replay-desc"))}</p>
    <label class="mp-dropzone">
        <input type="file" accept=".replay,.repl,.rpl" hidden>
        <span>${esc(this.app.menu.app.translation.get("menu.play.drop-replay"))}</span>
        <span class="mp-muted mp-file-name"></span>
    </label>
    <button class="btn-green mp-play-btn">${esc(this.app.menu.app.translation.get("menu.play.load-replay"))}</button>
</div>
<div class="mp-card">
    <h3 class="span-text-base">${esc(this.app.menu.app.translation.get("menu.play.recent-replays"))}</h3>
    <div class="mp-empty">${esc(this.app.menu.app.translation.get("menu.play.no-replays"))}</div>
</div>`
        const input=this.sections.replay!.querySelector("input[type=file]") as HTMLInputElement
        const name=this.sections.replay!.querySelector(".mp-file-name") as HTMLElement
        input.onchange=()=>name.textContent=input.files?.[0]?.name??""
    }
}
