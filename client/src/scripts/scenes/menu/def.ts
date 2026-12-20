// deno-lint-ignore-file no-explicit-any
import { Numeric, parseJSONC, Replay, TranslationManager } from "common/engine/core.ts";
import { formatToHtml, Frame, SaveManager, ResourcesManager, SettingOption, SettingDef, build_setting_input, ShowElement, HideElement, SettingsSaveManager } from "common/engine/web.ts";
import { type MenuScene } from "./scene.ts";
import { type mtctx, type PopupFunction, type CTabs, type MenuSubTabDef, type SubMenuOption } from "./components.ts";
import { LoadoutItemKind } from "common/scripts/definitions/loadout/skins.ts";
import { is_mobile, socials } from "../../main/config.ts";
import { FinalCredits, GamePlayOption } from "common/scripts/config/config.ts";
import { make_credits_markdown } from "common/scripts/others/functions.ts";
import { GameConstants } from "common/scripts/others/constants.ts";
import { BadgeDef } from "common/scripts/definitions/loadout/badges.ts";
import { GameItemType, GameObjectDefinitionType } from "common/scripts/definitions/utils.ts";
import { EmoteDef } from "common/scripts/definitions/loadout/emotes.ts";
import { GameDefinition, GameItem } from "common/scripts/definitions/game_defs.ts";
import { FireMode, ItemRank } from "common/scripts/others/item.ts";
import { GunClasses, GunDef } from "common/scripts/definitions/items/guns.ts";
import { MeleeDef } from "common/scripts/definitions/items/melees.ts";
import { GrenadeDef } from "common/scripts/definitions/items/grenades.ts";
import { ConsumibleDef } from "common/scripts/definitions/items/consumibles.ts";
import { ScopeDef } from "common/scripts/definitions/items/scopes.ts";
import { HelmetDef, VestDef } from "common/scripts/definitions/items/equipaments.ts";
import { BackpackDef } from "common/scripts/definitions/items/backpacks.ts";

export function yes_no_popup(msg:string,yes_text = "Yes",no_text = "No"): PopupFunction {
    return (popup) => {
        popup.parent.innerHTML=`
<p class="span-text">${msg}</p>
<div style="display:flex;flex-direction:column;gap:3px">
    <button id="popup-yes" class="btn-green">${yes_text}</button>
    <button id="popup-no" class="btn-red">${no_text}</button>
</div>`
        const yes = popup.parent.querySelector("#popup-yes") as HTMLButtonElement
        const no = popup.parent.querySelector("#popup-no") as HTMLButtonElement
        yes.onclick = () => {
            popup.resolve(true)
        }
        no.onclick = () => {
            popup.resolve(false)
        }
    }
}
export function warning_popup(msg:string,btn_msg:string="Ok"): PopupFunction {
    return (popup) => {
        popup.parent.style.cssText="text-align:center;font-family:'Russo-One';font-size:1.25vw;"
        popup.parent.innerHTML=`
<p class="span-text">${msg}</p>
<button id="continue" class="btn-green" style="font-size:3vw;">${btn_msg}</button>`
        const btn = popup.parent.querySelector("#continue") as HTMLButtonElement
        btn.onclick = () => {
            popup.resolve(undefined)
        }
    }
}
export function input_popup(msg:string,placeholder="message",enter_msg="Enter",limit?:number): PopupFunction {
    return (popup) => {
        popup.parent.innerHTML=`
<p class="span-text">${msg}</p>
<div style="display:flex;flex-direction:column;gap:3px">
    <input id="popup-input" class="text-input-green" placeholder="${placeholder}"></input>
    <button id="popup-enter" class="btn-green">${enter_msg}</button>
</div>`
        const input = popup.parent.querySelector("#popup-input") as HTMLInputElement
        const enter = popup.parent.querySelector("#popup-enter") as HTMLButtonElement
        input.onkeydown=(e)=>{
            if(e.keyCode===13)popup.resolve(input.value)
        }
        enter.onclick = () => {
            popup.resolve(input.value)
        }
    }
}

export function make_menu_settings(save: SaveManager,name:string, defs: (SettingDef|undefined)[],translation:TranslationManager){
    return (parent:HTMLDivElement)=>{
        parent.innerHTML=`<h1 class="span-text-base">${translation.get(name)}</h1>`
        for(const def of defs){
            if(!def)continue
            parent.appendChild(
                build_setting_input(def,translation,
                    // deno-lint-ignore ban-ts-comment
                    //@ts-ignore
                    def.var?save.settings.get_var(def.var):"",
                    {
                        on_change(val:any){
                            // deno-lint-ignore ban-ts-comment
                            //@ts-ignore
                            save.settings.set_var(def.var,val)
                        },
                    },
                )
            )
        }
    }
}
export function make_menu_campaign(campaign:Record<string,any>){
    return (parent:HTMLDivElement,ctx:mtctx)=>{
        for(const c in campaign.charpters){
            const charpter=campaign.charpters[c]
            const h2=document.createElement("h2")
            h2.className="span-text"
            h2.textContent=charpter.name
            parent.appendChild(h2)
            for(const l in charpter.levels){
                const level=charpter.levels[l]
                const level_div = document.createElement("div")
                level_div.className="menu-panel-ss menu-panel-blue"
                level_div.innerHTML = `
<h1>${level.meta.name}</h1>
<p>${level.meta.description}</p>
<button class="btn-green">Start Level</button>`
                parent.appendChild(level_div)
                const start_btn = level_div.querySelector(`.btn-green`) as HTMLButtonElement
                start_btn.onclick = async() => {
                    const si=await ctx.menu.popup.popup(yes_no_popup("Start With Intro?"))
                    //if(manager.play_callback)manager.play_callback({type:"campaign",path:"/"+level.path,start_with_intro:si})
                }
            }
        }
    }
}
export function make_menu_play_options(options:GamePlayOption[]){
    return (parent:HTMLDivElement,ctx:mtctx)=>{
        let m=0
        for(const p of options){
            const mb=document.createElement("div")
            mb.className="menu-panel-ss menu-panel-blue"
            mb.innerHTML=`<h1>${ctx.menu.app.translation.get(p.tname??"",{},p.name)}</h1>`
            for(const mode of p.content??[]){
                const btn=document.createElement("button")
                btn.className="btn-green"
                btn.innerText=ctx.menu.app.translation.get("menu.play.play-btn",{group_size:ctx.menu.app.translation.get("modes.group_size."+(mode.settings?.group_size??1))})
                /*const play_a:PlayArgs={type:"online",mode:m}
                btn.onclick=()=>{
                    if(m.game.play_callback)m.game.play_callback(play_a)
                }*/
                mb.appendChild(btn)
                parent.appendChild(mb)
                m++
            }
        }
    }
}
export function make_emotes_settings(save: SaveManager,resources:ResourcesManager,definitions:GameDefinition,emotes: (EmoteDef|BadgeDef|string)[],translation: TranslationManager,on_emote_click?:(e:EmoteDef|BadgeDef)=>void){
    return (parent: HTMLDivElement)=>{
        let selected_elem: HTMLElement|null=null
        let selected_elem_out: HTMLElement|null=null
        const vv:Record<string, HTMLDivElement>={}

        parent.innerHTML=`  
<h1 class="span-text">Active Emotes</h1>
<div class="loadout-icons-group active-emotes"></div>
<h1 class="span-text">Emotes Inventory</h1>
<div class="loadout-icons-group emotes-inventory"></div>`

        const emotes_g=parent.querySelector(".emotes-inventory") as HTMLDivElement
        function emote_click(e:MouseEvent){
            const t=e.currentTarget as HTMLDivElement
            const def=definitions.game_objects.valueString[t.dataset.id_string as string] as EmoteDef|BadgeDef
            if(!def)return
            on_emote_click?.(def)

            if(!selected_elem_out)return

            if(selected_elem)selected_elem.classList.remove("selected")
            selected_elem=t
            selected_elem.classList.add("selected")


            save.settings.set_var("loadout_emote_"+selected_elem_out.dataset.slot,def.id_string)

            let frame:Frame|undefined
            if(def.def_type===GameObjectDefinitionType.badge){
                frame=resources.get_frame(def.id_string)
            }else{
                frame=resources.get_frame("emote_"+def.id_string)
            }
            ;(selected_elem_out.querySelector(".icon") as HTMLImageElement).src=frame.url!
        }
        for(const e of emotes){
            if(typeof e==="string"){
                const el=document.createElement("h2")
                el.className="span-text"
                el.innerHTML=e
                emotes_g.appendChild(el)
                continue
            }
            let frame:Frame|undefined
            let name=""
            if(e.def_type===GameObjectDefinitionType.badge){
                frame=resources.get_frame(e.id_string)
                name=translation.get("badges."+e.id_string)+" Badge"
            }else{
                frame=resources.get_frame("emote_"+e.id_string)
                name=translation.get("emotes."+e.id_string)
            }
            const container=document.createElement("div")
            container.className="litem"
            if(frame){
                container.innerHTML=`
<span class="name">${name}</span>
<img class="icon" src="${frame.src}"/>
`
            }else{
                container.innerHTML=`
<span class="name">${translation.get("emotes."+e.id_string)}</span>
`
            }
            container.dataset.id_string=e.id_string
            container.onclick=emote_click
            emotes_g.appendChild(container)
            vv[e.id_string]=container
        }
        const active_g=parent.querySelector(".active-emotes") as HTMLDivElement
        const slots=[
            "top",
            "right",
            "bottom",
            "left",
            "victory",
            "death"
        ]
        for(const slot of slots){
            const cur_emote=definitions.game_objects.valueString[save.settings.get_var("loadout_emote_"+slot)] as EmoteDef|BadgeDef|undefined
            
            const container=document.createElement("div")
            container.className="litem emote-slot-"+slot
            container.dataset.slot=slot
            const name=translation.get("loadout.emotes."+slot)
            let frame:Frame|undefined
            if(cur_emote){
                if(cur_emote.def_type===GameObjectDefinitionType.badge){
                    frame=resources.get_frame(cur_emote.id_string)
                }else{
                    frame=resources.get_frame("emote_"+cur_emote.id_string)
                }
            }
            if(frame){
                container.innerHTML=`
<span class="name">${name}</span>
<img class="icon" src="${frame.url}"/>
`
            }else{
                container.innerHTML=`
<span class="name">${name}</span>
<img class="icon"/>
`
            }

            container.onclick=(e:MouseEvent)=>{
                const t=e.currentTarget as HTMLDivElement
                if(selected_elem_out===t){
                    selected_elem_out=null
                    t.classList.remove("selected")
                    if(selected_elem)selected_elem.classList.remove("selected")
                }else{
                    if(selected_elem_out)selected_elem_out.classList.remove("selected")
                    selected_elem_out=t
                    t.classList.add("selected")

                    const sv=save.settings.get_var("loadout_emote_"+container.dataset.slot!)
                    if(selected_elem)selected_elem.classList.remove("selected")
                    selected_elem=vv[sv]
                    selected_elem.classList.add("selected")
                }
            }

            active_g.appendChild(container)
        }
    }
}
export function make_badges_settings(save: SaveManager,resources: ResourcesManager,badges:BadgeDef[],translation: TranslationManager) {
    return (parent: HTMLDivElement) => {
        let selected: string=save.settings.get_var("loadout_badge")

        parent.innerHTML = `
<div class="loadout-icons-group items">
    <div class="litem" id_string=""></div>
</div>
`

        const null_elem=parent.querySelector(".litem") as HTMLDivElement
        null_elem.onclick=(e)=>{
            if(selectedElem)selectedElem.classList.remove("selected")
            selected=null_elem.dataset.id_string!
            selectedElem=null_elem
            null_elem.classList.add("selected")
            save.settings.set_var("loadout_badge",selected)
        }
        let selectedElem: HTMLDivElement|null
        if(!selected){
            selectedElem=null_elem
            selectedElem.classList.add("selected")
        }
        const inventory = parent.querySelector(".items") as HTMLDivElement
        for (const b of badges) {
            const div = document.createElement("div")
            div.className = "litem"
            div.dataset.id_string = b.id_string
            const icon=resources.get_frame(b.id_string)?.url
            div.innerHTML = `
<span class="name">${translation.get("badges."+b.id_string)}</span>
<img class="icon" src="${icon}">`

            if(b.id_string===selected){
                selectedElem=div
                div.classList.add("selected")
            }
            div.onclick = () => {
                if(selectedElem)selectedElem.classList.remove("selected")
                selected=div.dataset.id_string!
                selectedElem=div
                div.classList.add("selected")
                save.settings.set_var("loadout_badge",selected)
            }

            inventory.appendChild(div)
        }
    }
}
export function select_loadout_item(save: SaveManager,items: string[],slots:string[],icon_placeholder:string,variable: string,translation_item_begin: string,translation_slot_begin:string,translation: TranslationManager) {
    return (parent: HTMLDivElement) => {
        let selectedElem: HTMLDivElement | null = null
        let selectedSlot: HTMLDivElement | null = null

        parent.innerHTML = `
<span class="span-text">Active</span>
<div class="loadout-icons-group active-items"></div>
<span class="span-text">Inventory</span>
<div class="loadout-icons-group items"></div>
`
        const inventory = parent.querySelector(".items") as HTMLDivElement
        const vv:Record<string,HTMLDivElement>={}
        for (const id of items) {
            const div = document.createElement("div")
            div.className = "litem"
            div.dataset.id_string = id
            const icon=icon_placeholder+id+".svg"
            div.innerHTML = `
<span class="name">${translation.get(translation_item_begin + id)}</span>
<img class="icon" src="${icon}">
`
            div.onclick = () => {
                if(!selectedSlot)return

                const img = selectedSlot.querySelector(".icon") as HTMLImageElement
                img.src = icon_placeholder+id+".svg"

                if(selectedElem)selectedElem.classList.remove("selected")
                selectedElem=div
                div.classList.add("selected")
                save.settings.set_var(variable+selectedSlot.dataset.slot,id)
            }

            inventory.appendChild(div)
            vv[id]=div
        }
        const active = parent.querySelector(".active-items") as HTMLDivElement

        for (const slot of slots) {
            const value = save.settings.get_var(variable + slot)
            const div = document.createElement("div")
            div.className = "litem"
            div.dataset.slot = slot
            const icon = (value!=="")?icon_placeholder+value+".svg":""
            div.innerHTML = `
<span class="name">${translation.get(translation_slot_begin + slot)}</span>
<img class="icon" src="${icon}">
`
            div.onclick = () => {
                if (selectedSlot === div) {
                    div.classList.remove("selected")
                    selectedSlot = null
                    if(selectedElem)selectedElem.classList.remove("selected")
                } else {
                    selectedSlot?.classList.remove("selected")
                    selectedSlot = div
                    div.classList.add("selected")
                    
                    const sv=save.settings.get_var(variable+selectedSlot.dataset.slot)
                    if(selectedElem)selectedElem.classList.remove("selected")
                    selectedElem=vv[sv]
                    selectedElem.classList.add("selected")
                }
            }
            active.appendChild(div)
        }
    }
}
function item_stats(def:GameItem,definitions:GameDefinition):[string,string|number][]{
    const n=(v:number|undefined,d:number=2)=>v===undefined?"-":v.toFixed(d)
    const stats:[string,string|number][]=[["Rank",ItemRank[def.rank]??"-"]]
    switch(def.item_type){
        case GameItemType.gun:{
            const g=def as GunDef
            const b=g.bullet
            
            stats.push(
                ["Class",GunClasses[g.class]??"-"],
                ["Ammo",g.ammo_type],
            )
            if(b){
                stats.push(
                    ["Damage",`${n(b.def.damage)}${(b.count??1)>1?" x"+b.count:""}`],
                    ["DPS",n((b.def.damage*(b.count??1))*(1/(g.fire_delay??0.0001)),0)],
                )
            }
            stats.push(
                ["Fire Delay",`${n(g.fire_delay,3)}s`],
            )
            if(g.reload){
                stats.push(
                    ["Capacity",g.reload?.capacity],
                    ["Fire Time",n(g.reload?.capacity/(1/(g.fire_delay??0.0001)),2)]
                )
            }
            stats.push(
                ["Reload",g.reload?`${n(g.reload.delay)}s`:"-"],
                ["Spread",n(g.spread)],
                ["Range",b?n(b.def.range/2.5,0):"-"],
                ["Bullet Speed",b?n(b.def.speed,0):"-"]
            )
            if(g.speed_mod&&g.speed_mod!==1)stats.push(["Speed Mod",n(g.speed_mod??1)])
            break
        }
        case GameItemType.melee:{
            const m=def as MeleeDef
            stats.push(
                ["Damage",n(m.damage)],
                ["Attack Delay",`${n(m.attack_delay)}s`],
                ["Obstacle Mult",n(m.obstacle_mult??1)],
            )
            if(m.speed_mod&&m.speed_mod!==1)stats.push(["Speed Mod",n(m.speed_mod??1)])
            break
        }
        case GameItemType.grenade:{
            const g=def as GrenadeDef
            const explosion=definitions.explosions.getFromStringSafe(g.explosion??"")
            stats.push(
                ["Fuse",g.fuse?.time!==undefined?`${n(g.fuse.time)}s`:"-"],
            )
            if(g.cook_time!==undefined)stats.push(["Cook Time",n(g.cook_time)+"s"])
            if(explosion){
                stats.push(["Explosion Damage",explosion.damage])
                stats.push(["Explosion Radius",explosion.size.end])
                if(explosion.bullet){
                    stats.push(["Sharpel Count",explosion.bullet.count])
                    stats.push(["Sharpel Damage",explosion.bullet.def.damage])
                }
            }
            break
        }
        case GameItemType.consumible:{
            const c=def as ConsumibleDef
            if(c.consuming.type===0){
                stats.push(["Use Time",`${n(c.consuming.use_delay)}s`],["Effects",c.consuming.side_effects.length])
                if(c.consuming.boost_def)stats.push(["Boost",c.consuming.boost_def])
            }
            break
        }
        case GameItemType.scope:
            stats.push(["View",n(0.87/(def as ScopeDef).scope_view)])
            break
        case GameItemType.helmet:
        case GameItemType.vest:{
            const e=def as HelmetDef|VestDef
            stats.push(["Level",e.level],["Reduction",n(e.reduction*100)])
            if(e.defence>0)stats.push(["Defence",e.defence])
            break
        }
        case GameItemType.backpack:{
            const b=def as BackpackDef
            stats.push(["Level",b.level],["Slots",b.slots])
            break
        }
    }
    return stats
}
export function make_items_viewer(definitions:GameDefinition,resources:ResourcesManager,translation:TranslationManager,settings:SettingsSaveManager,on_item_click?:(def:GameItem)=>void){
    return (parent:HTMLDivElement)=>{
        parent.style.height="100%"
        parent.innerHTML=`
<div style="display:flex;flex-direction:column;gap:0.6vw;height:100%;min-height:0">
<div class="items-viewer-info menu-panel-blue" style="flex:none;display:flex;gap:1vw;align-items:flex-start;padding:0.6vw">
    <img class="icon" style="width:5vw;height:5vw;object-fit:contain;display:none">
    <div style="flex:1;min-width:0">
        <h2 class="span-text name" style="margin:0">Select an item</h2>
        <p class="span-text-base description" style="margin:0.3vw 0"></p>
        <div class="stats" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0.1vw 1vw"></div>
    </div>
</div>
<div class="items-viewer-list" style="flex:1;min-height:0;overflow-y:auto"></div>
</div>`
        const info=parent.querySelector(".items-viewer-info") as HTMLDivElement
        const info_icon=info.querySelector(".icon") as HTMLImageElement
        const info_name=info.querySelector(".name") as HTMLElement
        const info_desc=info.querySelector(".description") as HTMLElement
        const info_stats=info.querySelector(".stats") as HTMLDivElement
        const list=parent.querySelector(".items-viewer-list") as HTMLDivElement

        const item_name=(def:GameItem)=>translation.get(def.tname??`items.${def.id_string}`,{},def.name??def.id_string)
        const item_description=(def:GameItem)=>{
            const d=(def as {description?:string|boolean}).description
            if(!d)return ""
            return translation.get(typeof d==="string"?d:`items.description.${def.id_string}`)
        }
        const item_icon=(def:GameItem)=>{
            const skins=(def as HelmetDef).skins
            const frame=resources.get_frame(skins?.[0]??(def as {assets?:{item?:string}}).assets?.item??def.id_string)
            return frame?.url??frame?.src??""
        }

        let selected:HTMLDivElement|undefined
        const select=(def:GameItem,el:HTMLDivElement)=>{
            selected?.classList.remove("selected")
            selected=el
            el.classList.add("selected")
            const icon=item_icon(def)
            info_icon.src=icon
            info_icon.style.display=icon?"block":"none"
            info_name.textContent=item_name(def)
            info_desc.innerHTML=item_description(def)
            info_stats.replaceChildren()
            for(const [k,v] of item_stats(def,definitions)){
                const row=document.createElement("span")
                row.className="span-text-base"
                row.textContent=`${k}: ${v}`
                info_stats.appendChild(row)
            }
            on_item_click?.(def)
        }

        const all=Object.values(definitions.game_items.valueString)
        for(const cat of [GameItemType.gun,GameItemType.melee,GameItemType.grenade,GameItemType.consumible,GameItemType.ammo,GameItemType.scope,GameItemType.helmet,GameItemType.vest,GameItemType.backpack,GameItemType.accessory]){
            const items=all.filter((d)=>d.item_type===cat)
            if(!items.length)continue
            const title=document.createElement("h1")
            title.className="span-text"
            title.textContent=`${translation.get("items.category."+cat)} (${items.length})`
            const group=document.createElement("div")
            group.className="loadout-icons-group"
            for(const def of items){
                if(!settings.get_var("debug_enabled")&&(def.rank===ItemRank.Developer||(def.item_type===GameItemType.gun&&def.dual_from)))continue
                const el=document.createElement("div")
                el.className="litem"
                el.dataset.id_string=def.id_string
                el.title=def.id_string
                const icon=item_icon(def)
                el.innerHTML=`${icon?`<img class="icon" src="${icon}">`:""}`//<span class="name"></span>
                //;(el.querySelector(".name") as HTMLSpanElement).textContent=item_name(def)
                el.onclick=()=>select(def,el)
                group.appendChild(el)
            }
            list.append(title,group)
        }
    }
}
export interface ClothesCategory{
    kind:LoadoutItemKind
    var:string
    tname:string
}
export function make_clothes_settings(save:SaveManager,resources:ResourcesManager,definitions:GameDefinition,translation:TranslationManager,categories:ClothesCategory[]){
    return (parent:HTMLDivElement)=>{
        for(const cat of categories){
            const title=document.createElement("h1")
            title.className="span-text"
            title.textContent=translation.get(cat.tname)
            const group=document.createElement("div")
            group.className="loadout-icons-group"
            parent.append(title,group)

            let selected:HTMLDivElement|undefined
            const current=save.settings.get_var(cat.var)
            for(const def of Object.values(definitions.loadout.value)){
                if(def.item!==cat.kind)continue
                const div=document.createElement("div")
                div.className="litem"
                div.dataset.id_string=def.id_string
                const name=document.createElement("span")
                name.className="name"
                name.textContent=translation.get("loadout.items."+def.id_string,{},def.id_string)
                div.appendChild(name)

                let frame_src="loadout_icon_"+def.id_string
                if(cat.kind===LoadoutItemKind.Hair){
                    frame_src="human_"+def.id_string+"_front"
                }
                const frame=resources.frames[frame_src]
                if(frame){
                    const icon=document.createElement("img")
                    icon.className="icon"
                    icon.style.transform="rotate(90deg) translate(-50%,50%)"
                    icon.src=frame.url
                    div.appendChild(icon)
                }
                if(def.id_string===current){
                    selected=div
                    div.classList.add("selected")
                }
                div.onclick=()=>{
                    selected?.classList.remove("selected")
                    selected=div
                    div.classList.add("selected")
                    save.settings.set_var(cat.var,def.id_string)
                }
                group.appendChild(div)
            }
        }
    }
}
export function make_loadout_menu(menu:MenuScene,on_emote_click?:(def:EmoteDef|BadgeDef)=>void,on_item_click?:(def:GameItem)=>void):{options:SubMenuOption[],subtabs:Record<string,MenuSubTabDef>}{
    const save=menu.app.save
    const definitions=menu.app.definitions
    const translation=menu.app.translation
    const resources=menu.app.resources
    const hairs_types:SettingOption[]=[]
    const shirts_types:SettingOption[]=[]
    const legs_types:SettingOption[]=[]
    const foot_types:SettingOption[]=[]
    for(const l in definitions.loadout.value){
        if(definitions.loadout.value[l].item===LoadoutItemKind.Hair){
            hairs_types.push({
                name:definitions.loadout.value[l].id_string,
                value:definitions.loadout.value[l].id_string
            })
        }else if(definitions.loadout.value[l].item===LoadoutItemKind.Shirt){
            shirts_types.push({
                name:definitions.loadout.value[l].id_string,
                value:definitions.loadout.value[l].id_string
            })
        }else if(definitions.loadout.value[l].item===LoadoutItemKind.Leg){
            legs_types.push({
                name:definitions.loadout.value[l].id_string,
                value:definitions.loadout.value[l].id_string
            })
        }else if(definitions.loadout.value[l].item===LoadoutItemKind.Foot){
            foot_types.push({
                name:definitions.loadout.value[l].id_string,
                value:definitions.loadout.value[l].id_string
            })
        }
    }
    return {
        options:[
            {
                id:"character",
                type:"button",
                name:"menu.loadout.character",
                subtab:"character"
            },
            {
                id:"emotes",
                type:"button",
                name:"menu.loadout.emotes",
                subtab:"emotes"
            },
            {
                id:"wrapping",
                type:"button",
                name:"menu.loadout.wrapping",
                subtab:"wrapping"
            },
            {
                id:"badge",
                type:"button",
                name:"menu.loadout.badges",
                subtab:"badges"
            },
            {
                id:"items",
                type:"button",
                name:"menu.loadout.items",
                subtab:"items"
            },
        ],
        subtabs:{
            "character":{
                generate:(parent:HTMLDivElement)=>{
                    make_menu_settings(save,"menu.loadout.character",[
                        {
                            type:"input",
                            tname:"loadout.character.name",
                            var:"loadout_name",
                            limit:GameConstants.player.max_name_size
                        },
                        {
                            type:"color",
                            tname:"loadout.character.hair_tint",
                            var:"loadout_hair_tint",
                        },
                        {
                            type:"enum",
                            tname:"loadout.character.body_tint",
                            var:"loadout_body_tint",
                            options:[
                                {name:"1",value:"#f0a93f"},
                                {name:"2",value:"#a06e22"},
                                {name:"3",value:"#a06e22"},
                                {name:"4",value:"#d8a14e"},
                                {name:"5",value:"#ffcb7c"},
                                {name:"6",value:"#f39f67"}
                            ]
                        },
                        {
                            type:"toggle",
                            tname:"loadout.character.female",
                            var:"loadout_female",
                        },
                    ],translation)(parent)
                    const clothes=document.createElement("div")
                    parent.appendChild(clothes)
                    make_clothes_settings(save,resources,definitions,translation,[
                        {kind:LoadoutItemKind.Hair,var:"loadout_hair",tname:"loadout.character.hair_type"},
                        {kind:LoadoutItemKind.Shirt,var:"loadout_shirt",tname:"loadout.character.shirt"},
                        {kind:LoadoutItemKind.Leg,var:"loadout_legs",tname:"loadout.character.legs"},
                        {kind:LoadoutItemKind.Foot,var:"loadout_foot",tname:"loadout.character.shoes"},
                    ])(clothes)
                }
            },
            "emotes":{
                generate:make_emotes_settings(save,resources,definitions,[
                    "Emotes",
                    ...Object.values(definitions.emotes.value),
                    "Badges",
                    ...Object.values(definitions.badges.value)
                ],translation,on_emote_click)
            },
            "wrapping":{
                generate:(()=>{
                    const wrapping=Object.values(definitions.wrapping.value)
                    return select_loadout_item(save,["",...wrapping.map((w)=>w.id_string)],["weapons"],"/assets/img/menu/loadout/wrapping/wr_","loadout_wrapping_","wrapping.","loadout.wrapping.",translation)
                })()
            },
            "badges":{
                generate:(()=>{
                    const badges=Object.values(definitions.badges.value)
                    return make_badges_settings(save,resources,badges,translation)
                })()
            },
            "items":{
                generate:make_items_viewer(definitions,resources,translation,menu.app.save.settings,on_item_click)
            },
        }
    }
}
export async function MenuInitDefault(c:CTabs,menu:MenuScene){
    const save=menu.app.save
    const fs=menu.app.fs
    const translation=menu.app.translation
    const sounds=menu.app.sounds
    const input=menu.app.input

    const campaign_path="scripts/campaign"
    const campaign=parseJSONC(await fs.read_file(campaign_path+"/main.jsonc"))
    const debug_mode=save.settings.get_var("debug_enabled")
    for(const c in campaign.charpters){
        for(const l in campaign.charpters[c].levels){
            const path=campaign_path+"/"+campaign.charpters[c].levels[l]
            const txt=await fs.read_file(path+"/level.jsonc")
            campaign.charpters[c].levels[l]=parseJSONC(txt)
            campaign.charpters[c].levels[l].path=path
        }
    }

    c.set_tabs([
        {
            id:"play",
            name:"menu.options.play",
            subscene:"play",
            transition:"tv"
        },
        {
            id:"loadout",
            name:"menu.options.loadout",
            subscene:"loadout"
        },
        {
            id:"settings",
            name:"menu.options.settings",
            options:[
                {
                    id:"game",
                    type:"button",
                    name:"menu.settings.game",
                    subtab:"game"
                },
                {
                    id:"graphics",
                    type:"button",
                    name:"menu.settings.graphics",
                    subtab:"graphics"
                },
                {
                    id:"sounds",
                    type:"button",
                    name:"menu.settings.sounds",
                    subtab:"sounds"
                },
                {
                    id:"ui",
                    type:"button",
                    name:"menu.settings.ui",
                    subtab:"ui"
                },

//#if defined(is_desktop_port)
                is_mobile?undefined:{
                    id:"keybinds",
                    type:"button",
                    name:"menu.settings.keybinds",
                    subtab:"keybinds"
                },
//#endif
                {
                    id:"file",
                    type:"button",
                    name:"menu.settings.file",
                    subtab:"file"
                },
                debug_mode?{
                    id:"debug",
                    type:"button",
                    name:"menu.settings.debug",
                    subtab:"debug"
                }:undefined
            ],
            subtabs:{
                "game":{
                    generate:make_menu_settings(save,"menu.settings.game",[
                        menu.app.api_public?{
                            type:"enum",
                            tname:"settings.game.region",
                            var:"game_region",
                            options:menu.app.api_public.regions.map((v)=>{
                                return {
                                    name:translation.get("region."+v),
                                    value:v
                                }
                            }),
                        }:undefined,
                        {
                            type:"toggle",
                            tname:"settings.game.interpolation",
                            var:"game_interpolation",
                        },
                        {
                            type:"toggle",
                            tname:"settings.game.client_rot",
                            var:"game_client_rot",
                        },
                        /*{
                            type:"toggle",
                            tname:"settings.game.friendly_fire",
                            var:"game_friendly_fire",
                        },*/{
                            type:"toggle",
                            tname:"settings.game.tank_vehicle_control",
                            var:"game_tank_vehicle_control",
                        },
                        {
                            type:"toggle",
                            tname:"settings.game.ammo_outline",
                            var:"game_ammo_outline",
                        },
                    ],translation)
                },
                "graphics":{
                    generate:make_menu_settings(save,"menu.settings.graphics",[
                        {
                            type:"enum",
                            tname:"settings.graphics.resolution",
                            var:"graphics_resolution",
                            options:[
                                {name:"Low",value:"low"},
                                {name:"Medium",value:"medium"},
                            ],
                        },
                        {
                            type:"enum",
                            tname:"settings.graphics.particles",
                            var:"graphics_particles",
                            options:[
                                {name:"No",value:"0"},
                                {name:"Minimum",value:"1"},
                                {name:"Normal",value:"2"},
                            ],
                        },
                        {
                            type:"toggle",
                            tname:"settings.graphics.shadows",
                            var:"graphics_shadows",
                        },
                        {
                            type:"toggle",
                            tname:"settings.graphics.perspective",
                            var:"graphics_perspective",
                        },
                        {
                            type:"enum",
                            tname:"settings.graphics.post_proccess",
                            var:"graphics_post_proccess",
                            options:[
                                {name:"No",value:"0"},
                                {name:"Minimum",value:"1"},
                                {name:"Normal",value:"2"},
                            ],
                            on_set(val){
                                if(val>0)ShowElement(document.querySelector("#vignetting-gfx") as HTMLDivElement)
                                else HideElement(document.querySelector("#vignetting-gfx") as HTMLDivElement)

                                if(val>1)ShowElement(document.querySelector("#tiltshift-gfx") as HTMLDivElement)
                                else HideElement(document.querySelector("#tiltshift-gfx") as HTMLDivElement)
                            }
                        },
//#if defined(is_desktop_port)
                        (is_mobile)?undefined:{
                            type:"toggle",
                            tname:"settings.graphics.fullscreen",
                            var:"graphics_fullscreen",
                            on_set(enable:boolean){
                                //set_full_screen(enable)
                            }
                        },
//#endif
                    ],translation),
                },
                "sounds":{
                    generate:make_menu_settings(save,"menu.settings.sounds",[
                        {
                            type:"range",
                            tname:"settings.sounds.master_volume",
                            var:"sounds_master_volume",
                            on_set:(v:number)=>{
                                sounds.master_bus.set_volume(Numeric.clamp(v,0,1))
                            },
                            min:0,
                            max:1,
                            step:0.05
                        },
                        {
                            type:"range",
                            tname:"settings.sounds.music_volume",
                            var:"sounds_music_volume",
                            on_set:(v:number)=>{
                                sounds.get_bus("music").set_volume(Numeric.clamp(v,0,1))
                            },
                            min:0,
                            max:1,
                            step:0.05
                        },
                        {
                            type:"range",
                            tname:"settings.sounds.ambient_volume",
                            var:"sounds_ambient_volume",
                            on_set:(v:number)=>{
                                sounds.get_bus("ambient").set_volume(Numeric.clamp(v,0,1))
                            },
                            min:0,
                            max:1,
                            step:0.05
                        },
                        {
                            type:"toggle",
                            tname:"settings.sounds.gameplay_music",
                            var:"sounds_gameplay_music",
                        },
                    ],translation),
                },
                "ui":{
                    generate:make_menu_settings(save,"menu.settings.ui",[
                        {
                            type:"color",
                            tname:"settings.ui.primary_color",
                            var:"ui_primary_color",
                        },
                        {
                            type:"color",
                            tname:"settings.ui.secondary_color",
                            var:"ui_secondary_color",
                        },
                        {
                            type:"color",
                            tname:"settings.ui.tertiary_color",
                            var:"ui_tertiary_color",
                        },
                        {
                            type:"color",
                            tname:"settings.ui.positive_color",
                            var:"ui_positive_color",
                        },
                        {
                            type:"color",
                            tname:"settings.ui.negative_color",
                            var:"ui_negative_color",
                        },
                        {
                            type:"color",
                            tname:"settings.ui.special_color",
                            var:"ui_special_color",
                        },
                        {
                            type:"enum",
                            tname:"settings.ui.translation",
                            var:"ui_translation",
                            options:[
                                {name:"English",value:"en"},
                                //{name:"Espanhol",value:"es"},
                                {name:"Brazilian Portuguese",value:"pt-br"},
                                //{name:"Turkish",value:"tr"},
                                {name:"AK-47",value:"ak47"},
                            ],
                        },
//#if defined(is_desktop_port)
                        (is_mobile)?undefined:{
                            type:"toggle",
                            tname:"settings.ui.interactive",
                            var:"ui_interactive",
                        },
                        {
                            type:"toggle",
                            tname:"settings.ui.show_intro",
                            var:"ui_show_intro",
                        }
//#endif
                    ],translation),
                },
                "keybinds":{
                    generate:(parent)=>{
                        const generate_actions=()=>{
                            parent.innerHTML=`<h1 class="span-text-base">${translation.get("menu.settings.keybinds")}</h1>`
                            const actions=save.input_manager?.actions ?? {}
                            for(const [name,action] of Object.entries(actions)){
                                const row=document.createElement("div")
                                row.className="settings-row"

                                const current=document.createElement("span")
                                current.className="span-text"
                                current.textContent=" "+input.action_to_string(name)

                                const btn=document.createElement("button")
                                btn.className="btn-blue"
                                btn.textContent=translation.get("keybinds."+name)

                                btn.onclick=async()=>{
                                    btn.blur()
                                    const key:number=await menu.popup.popup(async(ctx)=>{
                                        ctx.parent.innerHTML=`
                                        <h2>Waiting Key</h2>
                                        <p>Press any key...</p>
                                        `
                                        ctx.resolve(await input.wait_for_any_key())
                                    })
                                    save.settings.set_action(name,{
                                        ...action,
                                        keys:[key]
                                    })
                                    current.textContent=" "+input.action_to_string(name)
                                }
                                row.append(btn,current)
                                parent.appendChild(row)
                            }
                            parent.appendChild(reset)
                        }
                        const reset=document.createElement("button")
                        reset.className="btn-red"
                        reset.textContent="Reset Keybinds"
                        reset.onclick=()=>{
                            save.input_manager?.resetAllActions()
                            if(save.settings.save_kind){
                                save.settings.save(save.settings.save_kind)
                            }
                            generate_actions()
                        }
                        generate_actions()
                    }
                },
                "debug":{
                    generate:make_menu_settings(save,"menu.settings.debug",[
                        {
                            type:"range",
                            min:0,
                            max:300,
                            step:1,
                            tname:"settings.debug.ping_emulation",
                            var:"debug_ping_emulation",
                        },
                        {
                            type:"input",
                            tname:"settings.debug.api_replace",
                            var:"debug_api_replace",
                        }
                    ],translation),
                },
                "file":{
                    generate(p){
                        p.innerHTML=`
<h1 class="span-text-base">Settings Data</h1>
<button class="btn-blue" id="btn-export-save">Export</button>
<button class="btn-blue" id="btn-import-save">Import</button>
<button class="btn-blue" id="btn-reset-save">Reset</button>
`
                        let btn=p.querySelector("#btn-export-save") as HTMLButtonElement
                        btn.onclick=async()=>{
                            await navigator.clipboard.writeText(save.settings.export())
                            menu.popup.popup(warning_popup("Copied To Clipboard"))
                        }
                        btn=p.querySelector("#btn-import-save") as HTMLButtonElement
                        btn.onclick=async()=>{
                            const txt:string=await menu.popup.popup(input_popup("Enter The Code"))
                            save.settings.import(txt)
                            self.location.reload()
                        }
                        btn=p.querySelector("#btn-reset-save") as HTMLButtonElement
                        btn.onclick=()=>{
                            save.settings.reset()
                            if(save.settings.save_kind)save.settings.save(save.settings.save_kind)
                            self.location.reload()
                        }
                    }
                }
            },
            on_close(){
                //self.location.reload()
            }
        },
        {
            id:"about",
            name:"menu.options.about",
            subtabs:{
                "social":{
                    generate:(parent:HTMLDivElement)=>{
                        parent.innerHTML=`
<h1 class="span-text-base">${translation.get("menu.about.social")}</h1>
<div class="social-links">
    <a href="${socials.discord}" target="_blank" class="social-link">
        <i class="social-icon discord"></i>
    </a>
    <a href="${socials.youtube}" target="_blank" class="social-link">
        <i class="social-icon youtube"></i>
    </a>
    <a href="${socials.github}" target="_blank" class="social-link">
        <i class="social-icon github"></i>
    </a>
    <a href="${socials.android}" target="_blank" class="social-link">
        <i class="social-icon android"></i>
    </a>
    <a href="${socials.windows}" target="_blank" class="social-link">
        <i class="social-icon windows"></i>
    </a>
    <a href="${socials.linux}" target="_blank" class="social-link">
        <i class="social-icon linux"></i>
    </a>
</div>`
                    }
                },
                "news":{
                    generate:async(parent:HTMLDivElement)=>{
                        const news_path="/scripts/news/"
                        parent.innerHTML=`<h1 class="span-text-base">${translation.get("menu.about.news")}</h1>`
                        const news=await(await fetch(news_path+"main.json")).json() as {order:{title:string,id:string}[]}
                        for(const n of news.order){
                            parent.innerHTML+=`<h2 class="span-text">${n.title}</h2>`
                            const d=document.createElement("div")
                            d.classList.add("update-item")
                            d.innerHTML=`<div class="menu-panel-blue background-menu-tt">${formatToHtml(await (await fetch(news_path+"content/"+n.id+".md")).text())}</div>`
                            //d.innerHTML+=`<a href="/pages/news/?id=${n.id}"><h3 class="span-text">See More</h3></a>`
                            parent.appendChild(d)
                        }
                    }
                },
                "rules":{
                    generate:(parent:HTMLDivElement)=>{
                        parent.innerHTML=`
<h1 class="span-text-base">${translation.get("menu.about.rules")}</h1>
<span>
<h2>Rules</h2>
<hr>
<h3>- Scripts, Hack, Macro and other</h3>
<h4>What Is A Hack?</h4>
<ul>
<p>
Hack Is An External Program That Gives Super Powers Or Improve Your Skills.
Programs Like Improved Client:
When Increse The Fps, Put Some Tools To Reduce Or Improve Graphics, Features Like A FPS Viewer Or More Interpolation.
Are Allowed. Because Dont Improve Your Skill And Give Powers
(Example: Better Client For Surgemd, Where It Optimizes, Etc.)
</p>
</ul>
<hr>
<h3>- Smurf</h3>
<ul>
<p>Smurf Are Illegal In ChampionShips, But Not In Ranked Matches(But Dont Abuse Of Smurf In Ranked Matches Else Warn)</p>
</ul>
<hr>
<h3>- Account Share</h3>
<ul>
<p>
Account Share Are Allowed.
but remember what the user does with his account is YOUR responsibility.
share your account just with peoples when you trust
</p>
</ul>
<hr>
<h3>Fake News</h3>
<ul>
<p>
content spreading any lie is prohibited.
example: I Play The New Update Of Surgemd.io Before Everyone.
If fake news is something that is not meant to be taken seriously, like jokes and memes: there shouldn't even be a punishment.
But if it's something serious, like: YouTube, Tiktok Or Instagram videos with the sole purpose of making money.
Spreading fake news about the game's future on credible sites, except forums.
menu.rule only applies to fake news. Criticism of the game is not considered fake news.
Without Power Abuse And Censure.
</p>
</ul>
<hr>
<h3>Toxic Behaviour</h3>
<ul>
<p>
Toxic Behaviour Are Not Allowed.
Racism, Xenofoby, Swearing And Another Things.
Toxic Behaviour Is Just Allowed In Private Rooms.
But In Public Rooms No.
</p>
</ul>
<hr>
<h3>Glitchs, Bugs And Exploits</h3>
<ul>
<p>
Bugs And Exploit Are Allowed.
Example Of Bug:
You Are Playing And You Kill Someone hitting the air.
menu.is a bug(luck).
Example Of Exploit:
Quickswitch And Overclock
Glitchs:
Glitchs Are Allowed Just To Report. If You Want Report A Glith For Developers You Have Permition To Do The Glitch.
Example Of Glithcs:
Infinity Ammo. Infinity Consumibles
</p>
</ul>
<hr>
<h3><strong>Most important rule</strong></h3>
<ul>
<p>
do not commit crimes, the punishment will vary depending on how heavy it was on your country
menu.rule is above everyone, even me, everyone has to follow it.
<h4>Examples</h4>
<p>
copyright theft, scan, harassment, doxing
</p>
</p>
</ul>
</span>`
                    }
                },
                "credits":{
                    generate:(parent:HTMLDivElement)=>{
                        parent.innerHTML=`
<span>
${formatToHtml(make_credits_markdown(FinalCredits))}
</span>
`
                    }
                }
            },
            options:[
                {
                    type:"button",
                    id:"social",
                    name:"menu.about.social",
                    subtab:"social"
                },
                {
                    type:"button",
                    id:"news",
                    name:"menu.about.news",
                    subtab:"news"
                },
                {
                    type:"button",
                    id:"rules",
                    name:"menu.about.rules",
                    subtab:"rules"
                },
                {
                    type:"button",
                    id:"credits",
                    name:"menu.about.credits",
                    subtab:"credits"
                },
            ],
        }
    ],menu)
}