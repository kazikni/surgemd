import { HideElement, ShowElement, UIModule } from "common/engine/web.ts";
import { type GameItem } from "common/scripts/definitions/game_defs.ts";
import { type HelmetDef } from "common/scripts/definitions/items/equipaments.ts";
import { InputActionType, type InputAction } from "common/scripts/net/input_packet.ts";
import { InventoryDisplay } from "common/scripts/others/constants.ts";
import { type Application } from "../../main/app.ts";
import { type ClientInventory, type ClientInventorySlot } from "../../objects/human/inventory.ts";
import { mobile_ui_enabled } from "../mobile.ts";
import { type SelfStateUpdate } from "../../objects/human/active_human.ts";

export class InventoryUI extends UIModule<Application>{
    push_action:(action:InputAction)=>void
    inventory?:ClientInventory

    element!:HTMLDivElement
    weapons!:HTMLDivElement
    items!:HTMLDivElement
    aitems!:HTMLDivElement
    iitems!:HTMLDivElement
    equipment!:HTMLDivElement
    equipment_fixed!:HTMLDivElement
    equipment_accessories!:HTMLDivElement
    tooltip!:HTMLDivElement
    tooltip_element?:HTMLElement
    tooltip_press_timer?:number
    tap={element:undefined as HTMLElement|undefined,count:0,time:0}

    weapon_elements:HTMLDivElement[]=[]
    item_elements:HTMLDivElement[]=[]
    aitem_elements=new Map<string,HTMLDivElement>()
    iitem_elements=new Map<string,HTMLDivElement>()
    equipment_elements:HTMLDivElement[]=[]

    constructor(push_action:(action:InputAction)=>void){
        super()
        this.push_action=push_action
    }

    on_init(){
        this.element=document.createElement("div")
        this.element.style.pointerEvents="none"
        this.element.innerHTML=`
            <div id="bottom-center-container">
                <div id="ui-weapons"></div>
                <div id="ui-items"></div>
            </div>
            <div id="ui-aitems"></div>
            <div id="ui-iitems"></div>
            <div id="ui-equipment">
                <div class="equipment-fixed"></div>
                <div class="equipment-accessories"></div>
            </div>
            <div id="item-tooltip">
                <div id="item-tooltip-title"></div>
                <div id="item-tooltip-description"></div>
            </div>
        `
        this.weapons=this.element.querySelector("#ui-weapons") as HTMLDivElement
        this.items=this.element.querySelector("#ui-items") as HTMLDivElement
        this.aitems=this.element.querySelector("#ui-aitems") as HTMLDivElement
        this.iitems=this.element.querySelector("#ui-iitems") as HTMLDivElement
        this.equipment=this.element.querySelector("#ui-equipment") as HTMLDivElement
        this.equipment_fixed=this.element.querySelector(".equipment-fixed") as HTMLDivElement
        this.equipment_accessories=this.element.querySelector(".equipment-accessories") as HTMLDivElement
        this.tooltip=this.element.querySelector("#item-tooltip") as HTMLDivElement
        HideElement(this.equipment)
        this.root.parent.appendChild(this.element)
    }
    on_destroy(){
        this.tooltip_cancel_press()
        this.element.remove()
    }
    on_clear(){
        this.inventory=undefined
        this.weapons.innerHTML=""
        this.items.innerHTML=""
        this.aitems.innerHTML=""
        this.iitems.innerHTML=""
        this.equipment_fixed.innerHTML=""
        this.equipment_accessories.innerHTML=""
        this.weapon_elements.length=0
        this.item_elements.length=0
        this.aitem_elements.clear()
        this.iitem_elements.clear()
        this.equipment_elements.length=0
        HideElement(this.equipment)
        this.tooltip_hide()
    }
    on_update(_dt:number){
        if(!this.tooltip_element)return
        if(!this.tooltip_element.isConnected||this.tooltip_element.style.display==="none"){
            this.tooltip_hide()
            return
        }
        if(mobile_ui_enabled()){
            const rect=this.tooltip_element.getBoundingClientRect()
            this.tooltip.style.left=`${rect.left+rect.width/2}px`
            this.tooltip.style.top=`${rect.top}px`
            return
        }
        const mouse=this.app.input.real_mouse_position
        this.tooltip.style.left=`${mouse.x-10}px`
        this.tooltip.style.top=`${mouse.y-10}px`
    }
    on_signal(signal:string,content:SelfStateUpdate){
        if(signal==="self_state"){
            this.inventory=content.inventory
            this.render()
        }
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
        if(img.getAttribute("src")!==url)img.src=url
        img.style.display=url?"block":"none"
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
        if(value<0)return
        this.push_action({type:InputActionType.drop,drop_kind:kind,drop:value})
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
        if(value<0)return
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
    tooltip_show(el:HTMLElement){
        if(!el.dataset.item_name)return
        (this.tooltip.children[0] as HTMLDivElement).innerText=el.dataset.item_name
        ;(this.tooltip.children[1] as HTMLDivElement).innerHTML=el.dataset.item_description??""
        this.tooltip_element=el
        this.tooltip.classList.add("tooltip-visible")
    }
    tooltip_hide(){
        this.tooltip_cancel_press()
        this.tooltip_element=undefined
        this.tooltip?.classList.remove("tooltip-visible")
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
        while(this.weapon_elements.length>slots.length)this.weapon_elements.pop()!.remove()
        while(this.weapon_elements.length<slots.length){
            const i=this.weapon_elements.length
            const el=document.createElement("div")
            el.className="weapon-slot"
            el.innerHTML=`<img class="weapon-slot-image" draggable="false"><span class="weapon-slot-number">${i+1}</span><span class="weapon-slot-name"></span>`
            el.dataset.item_value=i.toString()
            this.bind_slot(el,1)
            this.weapons.appendChild(el)
            this.weapon_elements.push(el)
        }
        for(let i=0;i<slots.length;i++){
            const s=slots[i]
            const el=this.weapon_elements[i]
            const def=s.count>0?s.item:undefined
            this.set_image(el.children[0] as HTMLImageElement,def?this.item_frame(def,s.skin):undefined)
            const name=def?this.item_name(def):""
            if((el.children[2] as HTMLSpanElement).innerText!==name)(el.children[2] as HTMLSpanElement).innerText=name
            this.set_tooltip(el,def)
            el.classList.toggle("weapon-slot-selected",s.index===inv.hand_index)
        }
    }
    render_items(inv:ClientInventory){
        const slots=inv.item_slots
        while(this.item_elements.length>slots.length)this.item_elements.pop()!.remove()
        while(this.item_elements.length<slots.length){
            const i=this.item_elements.length
            const el=document.createElement("div")
            el.className="inventory-item-slot"
            el.innerHTML=`<div class="slot-number">${i+4}</div><div class="slot-count"></div><img class="slot-image" draggable="false">`
            el.dataset.item_value=i.toString()
            this.bind_slot(el,3)
            this.items.appendChild(el)
            this.item_elements.push(el)
        }
        for(let i=0;i<slots.length;i++){
            const s=slots[i]
            const el=this.item_elements[i]
            const count=el.children[1] as HTMLDivElement
            const def=s.count>0?s.item:undefined
            this.set_image(el.children[2] as HTMLImageElement,def?this.item_frame(def):undefined)
            count.textContent=def?`${s.count}`:""
            count.classList.toggle("item-maximized",def!==undefined&&s.count>=inv.item_limit(def))
            el.classList.toggle("slot-empty",!def)
            this.set_tooltip(el,def)
        }
    }
    render_aitems(inv:ClientInventory){
        const amounts:Record<string,number>={}
        for(const g of inv.groups){
            if(g.type!=="amount")continue
            for(const id in g.amounts)if(g.amounts[id]>0)amounts[id]=(amounts[id]??0)+g.amounts[id]
        }
        const keys=Object.keys(amounts).sort((a,b)=>this.app.definitions.game_items.keysString[a]-this.app.definitions.game_items.keysString[b])
        for(const [k,el] of this.aitem_elements){
            if(amounts[k]!==undefined)continue
            if(this.tooltip_element===el)this.tooltip_hide()
            el.remove()
            this.aitem_elements.delete(k)
        }
        for(const k of keys){
            const def=this.app.definitions.game_items.valueString[k]
            let el=this.aitem_elements.get(k)
            if(!el){
                el=document.createElement("div")
                el.className="aitem-slot"
                el.innerHTML=`<img class="icon" draggable="false" src="${this.frame_url(k)}"><span class="count"></span>`
                el.dataset.item_value=inv.definitions.game_items.keysString[def.id_string].toString()
                this.bind_slot(el,2)
                this.aitem_elements.set(k,el)
                this.set_tooltip(el,def)
            }
            const span=el.children[1] as HTMLSpanElement
            span.innerText=`${amounts[k]}${(def as {liquid?:boolean}).liquid?"L":""}`
            span.classList.toggle("item-maximized",amounts[k]>=inv.item_limit(def))
            this.aitems.appendChild(el)
        }
    }
    render_iitems(inv:ClientInventory){
        const selected=new Set<string>()
        const includes:GameItem[]=[]
        for(const g of inv.groups){
            if(g.type!=="include"||g.display===InventoryDisplay.None)continue
            includes.push(...g.includes)
            if(g.selected)selected.add(g.selected.id_string)
        }
        const ids=new Set(includes.map((d)=>d.id_string))
        for(const [k,el] of this.iitem_elements){
            if(ids.has(k))continue
            el.remove()
            this.iitem_elements.delete(k)
        }
        for(const def of includes){
            let el=this.iitem_elements.get(def.id_string)
            if(!el){
                el=document.createElement("div")
                el.className="scope-slot"
                el.innerHTML=`<img class="icon" draggable="false" src="${this.frame_url(def.id_string)}">`
                el.dataset.item_value=inv.definitions.game_items.keysString[def.id_string].toString()
                this.bind_slot(el,5)
                this.set_tooltip(el,def)
                this.iitem_elements.set(def.id_string,el)
            }
            el.classList.toggle("scope-slot-selected",selected.has(def.id_string))
            this.iitems.appendChild(el)
        }
    }
    render_equipment(inv:ClientInventory){
        const slots=inv.equipment_slots
        while(this.equipment_elements.length>slots.length)this.equipment_elements.pop()!.remove()
        while(this.equipment_elements.length<slots.length){
            const el=document.createElement("div")
            el.className="equipment-slot"
            el.dataset.item_value=this.equipment_elements.length.toString()
            this.bind_slot(el,6)
            this.equipment_elements.push(el)
        }
        let any=false
        for(let i=0;i<slots.length;i++){
            const s=slots[i]
            const el=this.equipment_elements[i]
            const parent=s.group.display===InventoryDisplay.Accessory?this.equipment_accessories:this.equipment_fixed
            if(el.parentElement!==parent)parent.appendChild(el)
            if(!this.render_equipment_slot(el,s))continue
            any=true
        }
        if(any)ShowElement(this.equipment)
        else HideElement(this.equipment)
    }
    render_equipment_slot(el:HTMLDivElement,s:ClientInventorySlot):boolean{
        const def=s.count>0&&!s.is_default?s.item:undefined
        this.set_tooltip(el,def)
        if(!def){
            el.innerHTML=""
            el.dataset.frame=""
            HideElement(el)
            return false
        }
        const frame=this.item_frame(def,s.skin)
        const level=(def as {level?:number}).level
        const special=(def as {special?:boolean}).special
        const key=`${frame}:${level}:${special}`
        if(el.dataset.frame!==key){
            el.dataset.frame=key
            el.innerHTML=`${level!==undefined?`<span class="span-text-base${special?" item-maximized":""}">Level ${level}</span>`:""}<img class="slot-image" draggable="false" src="${this.frame_url(frame)}">`
        }
        ShowElement(el)
        el.style.pointerEvents="auto"
        return true
    }
}
