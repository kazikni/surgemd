import { HideElement, ShowElement } from "common/engine/web.ts";
import { type GameItem } from "common/scripts/definitions/game_defs.ts";
import { type HelmetDef } from "common/scripts/definitions/items/equipaments.ts";
import { InputActionType, type InputAction } from "common/scripts/net/input_packet.ts";
import { InventoryDisplay } from "common/scripts/others/constants.ts";
import { type ClientInventory } from "../../instances/objects/human/inventory.ts";
import { mobile_ui_enabled } from "../mobile.ts";
import { type SelfStateUpdate } from "../../instances/objects/human/active_human.ts";
import { HumanUIModule } from "./human_ui.ts";

export class InventoryUI extends HumanUIModule{
    declare element:HTMLDivElement
    inventory?:ClientInventory

    weapons!:HTMLDivElement
    items!:HTMLDivElement
    aitems!:HTMLDivElement
    iitems!:HTMLDivElement
    equipment!:HTMLDivElement
    tooltip!:HTMLDivElement
    tooltip_element?:HTMLElement
    tooltip_press_timer?:number
    tap={element:undefined as HTMLElement|undefined,count:0,time:0}

    weapon_elements:HTMLDivElement[]=[]
    item_elements:HTMLDivElement[]=[]
    equipment_elements:HTMLDivElement[]=[]
    aitem_elements=new Map<string,HTMLDivElement>()
    iitem_elements=new Map<string,HTMLDivElement>()
    keys=new WeakMap<HTMLElement,string>()

    on_init(){
        this.weapons=this.root.parent.querySelector("#ui-weapons") as HTMLDivElement
        this.items=this.root.parent.querySelector("#ui-items") as HTMLDivElement
        this.aitems=this.root.parent.querySelector("#ui-aitems") as HTMLDivElement
        this.iitems=this.root.parent.querySelector("#ui-iitems") as HTMLDivElement
        this.equipment=this.root.parent.querySelector("#ui-equipment") as HTMLDivElement
        this.tooltip=this.root.parent.querySelector("#item-tooltip") as HTMLDivElement
        HideElement(this.equipment)
    }
    on_destroy(){
        this.tooltip_cancel_press()
    }
    on_clear(){
        this.inventory=undefined
        this.tooltip_hide()
        this.tap.element=undefined
        this.weapons.replaceChildren()
        this.items.replaceChildren()
        this.aitems.replaceChildren()
        this.iitems.replaceChildren()
        this.equipment.replaceChildren()
        this.weapon_elements.length=0
        this.item_elements.length=0
        this.equipment_elements.length=0
        this.aitem_elements.clear()
        this.iitem_elements.clear()
        HideElement(this.equipment)
    }
    on_update(_dt:number){
        const el=this.tooltip_element
        if(!el)return
        if(!el.isConnected||el.style.display==="none"){
            this.tooltip_hide()
            return
        }
        if(mobile_ui_enabled()){
            const rect=el.getBoundingClientRect()
            this.move_tooltip(rect.left+rect.width/2,rect.top)
            return
        }
        const mouse=this.app.input.real_mouse_position
        this.move_tooltip(mouse.x-10,mouse.y-10)
    }
    on_signal(signal:string,content:SelfStateUpdate){
        if(signal!=="self_state"||content.human!==this.human)return
        if(this.inventory===content.inventory&&!content.inventory.changed)return
        this.inventory=content.inventory
        this.render()
    }

    push_action(action:InputAction){
        this.human?.active.actions.push(action)
    }
    item_name(def:GameItem):string{
        return this.app.translation.get(def.tname??`items.${def.id_string}`,{},def.name??def.id_string)
    }
    item_description(def:GameItem):string{
        const description=(def as {description?:string|boolean}).description
        if(!description)return ""
        return this.app.translation.get(typeof description==="string"?description:`items.description.${def.id_string}`)
    }
    item_frame(def:GameItem,skin?:number):string{
        const skins=(def as HelmetDef).skins
        if(skin!==undefined&&skins?.[skin])return skins[skin]
        return (def as {assets?:{item?:string}}).assets?.item??def.id_string
    }
    frame_url(name:string):string{
        return this.app.resources.get_frame(name)?.url??""
    }
    set_image(img:HTMLImageElement,name?:string){
        const url=name?this.frame_url(name):""
        if((img.getAttribute("src")??"")!==url)img.src=url
        if(url)ShowElement(img)
        else HideElement(img)
    }
    changed(el:HTMLElement,key:string):boolean{
        if(this.keys.get(el)===key)return false
        this.keys.set(el,key)
        return true
    }
    place(parent:HTMLElement,el:HTMLElement,index:number){
        const at=parent.children[index]
        if(at!==el)parent.insertBefore(el,at??null)
    }
    make_slot(parent:HTMLElement,class_name:string,html:string,value:number,kind:number):HTMLDivElement{
        const el=document.createElement("div")
        el.className=class_name
        el.innerHTML=html
        el.dataset.item_value=value.toString()
        this.bind_slot(el,kind)
        parent.appendChild(el)
        return el
    }
    remove_slot(el:HTMLElement){
        if(this.tooltip_element===el)this.tooltip_hide()
        el.remove()
    }

    bind_slot(el:HTMLElement,kind:number){
        el.style.pointerEvents="auto"
        el.addEventListener("mousedown",(e)=>{
            if(mobile_ui_enabled())return
            this.on_slot_click(e,el,kind)
        })
        el.addEventListener("mouseenter",()=>{
            if(mobile_ui_enabled())return
            this.tooltip_show(el)
        })
        el.addEventListener("mouseleave",()=>{
            if(mobile_ui_enabled())return
            this.tooltip_hide()
        })
        el.addEventListener("touchstart",()=>{
            if(!mobile_ui_enabled())return
            this.tooltip_start_press(el)
            this.on_slot_tap(el,kind)
        })
        el.addEventListener("touchmove",()=>{
            if(!mobile_ui_enabled())return
            this.tooltip_cancel_press()
        })
        el.addEventListener("touchend",()=>{
            if(!mobile_ui_enabled())return
            this.tooltip_hide()
        })
        el.addEventListener("touchcancel",()=>{
            if(!mobile_ui_enabled())return
            this.tooltip_hide()
        })
    }
    on_slot_tap(el:HTMLElement,kind:number){
        const now=performance.now()
        if(this.tap.element!==el||now-this.tap.time>500)this.tap.count=0
        this.tap.element=el
        this.tap.time=now
        this.tap.count++
        if(this.tap.count===1){
            this.on_slot_touch(el,kind)
        }else if(this.tap.count>=3){
            this.tap.count=0
            this.on_slot_drop(el,kind)
        }
    }
    on_slot_drop(el:HTMLElement,kind:number){
        const value=parseInt(el.dataset.item_value??"-1")
        if(value<0||!this.human?.scene.can_act)return
        this.push_action({type:InputActionType.drop,drop_kind:kind,drop:value})
    }
    on_slot_click(e:MouseEvent,el:HTMLElement,kind:number){
        const value=parseInt(el.dataset.item_value??"-1")
        if(value<0)return
        if(e.button===2){
            this.on_slot_drop(el,kind)
            return
        }
        if(e.button!==0||!this.app.save.settings.get_var("ui_interactive"))return
        this.on_slot_touch(el,kind)
    }
    on_slot_touch(el:HTMLElement,kind:number){
        const value=parseInt(el.dataset.item_value??"-1")
        const scene=this.human?.scene
        if(value<0||!scene?.can_act)return
        if(scene.communication_mode){
            this.emote_slot(kind,value)
            return
        }
        switch(kind){
            case 1:
                this.push_action({type:InputActionType.set_hand,hand:value})
                break
            case 3:
                this.push_action({type:InputActionType.use_item,slot:value})
                break
            case 5:
                this.push_action({type:InputActionType.set_scope,scope_id:value})
                break
        }
    }

    emote_slot(kind:number,value:number){
        const inv=this.inventory
        let def:GameItem|undefined
        switch(kind){
            case 1:{
                const s=inv?.hand_slots[value]
                if(s&&s.count>0)def=s.item
                break
            }
            case 3:{
                const s=inv?.item_slots[value]
                if(s&&s.count>0)def=s.item
                break
            }
            case 6:{
                const s=inv?.equipment_slots[value]
                if(s&&s.count>0&&!s.is_default)def=s.item
                break
            }
            case 2:
            case 5:
                def=this.app.definitions.game_items.valueNumber[value]
                break
        }
        if(!def)return
        this.push_action({type:InputActionType.emote,id:this.app.definitions.game_objects.keysString[def.id_string]})
    }
    tooltip_start_press(el:HTMLElement){
        this.tooltip_cancel_press()
        if(!el.dataset.item_name)return
        this.tooltip_press_timer=setTimeout(()=>{
            this.tooltip_press_timer=undefined
            if(el.isConnected)this.tooltip_show(el)
        },500) as unknown as number
    }
    tooltip_cancel_press(){
        if(this.tooltip_press_timer===undefined)return
        clearTimeout(this.tooltip_press_timer)
        this.tooltip_press_timer=undefined
    }
    tooltip_show(el:HTMLElement){
        if(!el.dataset.item_name)return
        ;(this.tooltip.children[0] as HTMLDivElement).innerText=el.dataset.item_name
        ;(this.tooltip.children[1] as HTMLDivElement).innerHTML=el.dataset.item_description??""
        this.tooltip_element=el
        this.tooltip.classList.add("tooltip-visible")
    }
    tooltip_hide(){
        this.tooltip_cancel_press()
        this.tooltip_element=undefined
        this.tooltip?.classList.remove("tooltip-visible")
    }
    move_tooltip(x:number,y:number){
        const left=`${x}px`
        const top=`${y}px`
        if(this.tooltip.style.left!==left)this.tooltip.style.left=left
        if(this.tooltip.style.top!==top)this.tooltip.style.top=top
    }
    set_tooltip(el:HTMLElement,def?:GameItem){
        el.dataset.item_name=def?this.item_name(def):""
        el.dataset.item_description=def?this.item_description(def):""
        if(!def&&this.tooltip_element===el)this.tooltip_hide()
    }

    render(){
        const inv=this.inventory
        if(!inv)return
        this.render_weapons(inv)
        this.render_items(inv)
        this.render_aitems(inv)
        this.render_iitems(inv)
        this.render_equipment(inv)
    }
    render_weapons(inv:ClientInventory){
        const slots=inv.hand_slots
        while(this.weapon_elements.length>slots.length)this.remove_slot(this.weapon_elements.pop()!)
        while(this.weapon_elements.length<slots.length){
            const i=this.weapon_elements.length
            this.weapon_elements.push(this.make_slot(this.weapons,"weapon-slot",`<img class="weapon-slot-image" draggable="false"><span class="weapon-slot-number">${i+1}</span><span class="weapon-slot-name"></span>`,i,1))
        }
        for(let i=0;i<slots.length;i++){
            const s=slots[i]
            const el=this.weapon_elements[i]
            const def=s.count>0?s.item:undefined
            el.classList.toggle("weapon-slot-selected",s.index===inv.hand_index)
            if(!this.changed(el,`${def?.id_string}:${s.skin}`))continue
            this.set_image(el.children[0] as HTMLImageElement,def?this.item_frame(def,s.skin):undefined)
            el.children[2].textContent=def?this.item_name(def):""
            this.set_tooltip(el,def)
        }
    }
    render_items(inv:ClientInventory){
        const slots=inv.item_slots
        while(this.item_elements.length>slots.length)this.remove_slot(this.item_elements.pop()!)
        while(this.item_elements.length<slots.length){
            const i=this.item_elements.length
            this.item_elements.push(this.make_slot(this.items,"inventory-item-slot",`<div class="slot-number">${i+4}</div><div class="slot-count"></div><img class="slot-image" draggable="false">`,i,3))
        }
        for(let i=0;i<slots.length;i++){
            const s=slots[i]
            const el=this.item_elements[i]
            const def=s.count>0?s.item:undefined
            const max=def!==undefined&&s.count>=inv.item_limit(def)
            if(!this.changed(el,`${def?.id_string}:${s.count}:${max}`))continue
            const count=el.children[1]
            count.textContent=def?`${s.count}`:""
            count.classList.toggle("item-maximized",max)
            el.classList.toggle("slot-empty",!def)
            this.set_image(el.children[2] as HTMLImageElement,def?this.item_frame(def):undefined)
            this.set_tooltip(el,def)
        }
    }
    render_aitems(inv:ClientInventory){
        const amounts:Record<string,number>={}
        for(const g of inv.groups){
            if(g.type!=="amount")continue
            for(const id in g.amounts)if(g.amounts[id]>0)amounts[id]=(amounts[id]??0)+g.amounts[id]
        }
        const items=this.app.definitions.game_items
        const keys=Object.keys(amounts).sort((a,b)=>items.keysString[a]-items.keysString[b])
        for(const [k,el] of this.aitem_elements){
            if(amounts[k]!==undefined)continue
            this.remove_slot(el)
            this.aitem_elements.delete(k)
        }
        for(let i=0;i<keys.length;i++){
            const k=keys[i]
            const def=items.valueString[k]
            let el=this.aitem_elements.get(k)
            if(!el){
                el=this.make_slot(this.aitems,"aitem-slot",`<img class="icon" draggable="false" src="${this.frame_url(k)}"><span class="count"></span>`,items.keysString[k],2)
                this.set_tooltip(el,def)
                this.aitem_elements.set(k,el)
            }
            this.place(this.aitems,el,i)
            const text=`${Math.round(amounts[k])}${(def as {liquid?:boolean}).liquid?"L":""}`
            const max=amounts[k]>=inv.item_limit(def)
            if(!this.changed(el,`${text}:${max}`))continue
            el.children[1].textContent=text
            el.children[1].classList.toggle("item-maximized",max)
        }
    }
    render_iitems(inv:ClientInventory){
        const selected=new Set<string>()
        const includes=new Map<string,GameItem>()
        for(const g of inv.groups){
            if(g.type!=="include"||g.display===InventoryDisplay.None)continue
            for(const d of g.includes)includes.set(d.id_string,d)
            if(g.selected)selected.add(g.selected.id_string)
        }
        for(const [k,el] of this.iitem_elements){
            if(includes.has(k))continue
            this.remove_slot(el)
            this.iitem_elements.delete(k)
        }
        let i=0
        for(const [k,def] of includes){
            let el=this.iitem_elements.get(k)
            if(!el){
                el=this.make_slot(this.iitems,"scope-slot",`<img class="icon" draggable="false" src="${this.frame_url(k)}">`,this.app.definitions.game_items.keysString[k],5)
                this.set_tooltip(el,def)
                this.iitem_elements.set(k,el)
            }
            this.place(this.iitems,el,i++)
            el.classList.toggle("scope-slot-selected",selected.has(k))
        }
    }
    render_equipment(inv:ClientInventory){
        const slots=inv.equipment_slots
        while(this.equipment_elements.length>slots.length)this.remove_slot(this.equipment_elements.pop()!)
        while(this.equipment_elements.length<slots.length){
            const el=this.make_slot(this.equipment,"equipment-slot","",this.equipment_elements.length,6)
            HideElement(el)
            this.equipment_elements.push(el)
        }
        let any=false
        for(let i=0;i<slots.length;i++){
            const s=slots[i]
            const el=this.equipment_elements[i]
            const def=s.count>0&&!s.is_default?s.item:undefined
            if(def)any=true
            if(!this.changed(el,`${def?.id_string}:${s.skin}`))continue
            this.set_tooltip(el,def)
            if(!def){
                HideElement(el)
                el.replaceChildren()
                continue
            }
            ShowElement(el)
            el.style.pointerEvents="auto"
            const level=(def as {level?:number}).level
            const special=(def as {special?:boolean}).special
            el.innerHTML=`${level!==undefined?`<span class="span-text-base${special?" item-maximized":""}">Level ${level}</span>`:""}<img class="slot-image" draggable="false" src="${this.frame_url(this.item_frame(def,s.skin))}">`
        }
        if(any)ShowElement(this.equipment)
        else HideElement(this.equipment)
    }
}
