import { HideElement, ShowElement } from "common/engine/web.ts";
import { BoostDef } from "common/scripts/definitions/player/boosts.ts";
import { Numeric } from "common/engine/core.ts";
import { SelfStateUpdate } from "../../instances/objects/human/active_human.ts";
import { ClientInventory } from "../../instances/objects/human/inventory.ts";
import { GameItemType } from "common/scripts/definitions/utils.ts";
import { GunDef } from "common/scripts/definitions/items/guns.ts";
import { HumanUIModule } from "./human_ui.ts";

export class BottomLeftModule extends HumanUIModule{
    declare element:HTMLDivElement

    hand_info_container!:HTMLDivElement
    hand_info_count!:HTMLSpanElement
    hand_info_consume_type!:HTMLImageElement
    hand_key:string=""

    action_container!: HTMLDivElement
    action_text!: HTMLSpanElement
    current_action?: { delay: number; start: number }

    health_bar_container!:HTMLDivElement
    health_bar_interior!:HTMLDivElement
    health_bar_animation!:HTMLDivElement
    health_bar_amount!:HTMLSpanElement

    boost_bar_container!:HTMLDivElement
    boost_bar_interior!:HTMLDivElement
    boost_bar_animation!:HTMLDivElement
    boost_bar_amount!:HTMLSpanElement

    knocked:boolean=false
    health:number=100
    max_health:number=100

    boost:number=0
    max_boost:number=100
    boost_def!:BoostDef

    inventory?:ClientInventory

    override on_signal(signal: string, content: SelfStateUpdate): void {
        if(signal!=="self_state"||content.human!==this.human)return
        const knocked=content.human.knocked
        if(this.health!==content.health||this.max_health!==content.max_health||this.knocked!==knocked){
            this.health=content.health
            this.max_health=content.max_health
            this.knocked=knocked
            this.render_health()
        }
        if(this.boost!==content.boost||this.max_boost!==content.max_boost||this.boost_def.id_number!==content.boost_def){
            this.boost=content.boost
            this.max_boost=content.max_boost
            this.boost_def=this.app.definitions.boosts.getFromNumber(content.boost_def)
            this.render_boost()
        }
        if(this.inventory!==content.inventory||content.inventory.changed){
            this.inventory=content.inventory
            this.render_hand_info()
        }
        if(content.dirty.action){
            if(content.action!==undefined){
                this.current_action={
                    delay:content.action,
                    start:performance.now(),
                }
            }else{
                this.current_action=undefined
                HideElement(this.action_container)
            }
        }
    }
    override on_init(): void {
        this.element=document.createElement("div")
        this.element.id="bottom-left-container"
        this.element.innerHTML=`
<div id="action-info" class="ui-panel">
    <span id="action-info-delay"></span>
</div>
<div id="hand-info" class="ui-panel">
    <img id="hand-info-consume-type"></img>
    <span id="hand-info-count"></span>
</div>
<div id="boost-bar-container" class="ui-panel">
    <div id="boost-bar-animation"></div>
    <div id="boost-bar"></div>
    <span id="boost-bar-amount"></span>
</div>
<div id="health-bar-container" class="ui-panel">
    <div id="health-bar-basic-heal"></div>
    <div id="health-bar-animation"></div>
    <div id="health-bar"></div>
    <span id="health-bar-amount"></span>
</div>`
        this.root.parent.appendChild(this.element)

        this.hand_info_container=this.element.querySelector("#hand-info") as HTMLDivElement
        this.hand_info_count=this.element.querySelector("#hand-info-count") as HTMLDivElement
        this.hand_info_consume_type=this.element.querySelector("#hand-info-consume-type") as HTMLImageElement

        this.action_container=this.element.querySelector("#action-info") as HTMLDivElement
        this.action_text=this.element.querySelector("#action-info-delay") as HTMLSpanElement

        this.health_bar_container=this.element.querySelector("#health-bar-container") as HTMLDivElement
        this.health_bar_interior=this.element.querySelector("#health-bar") as HTMLDivElement
        this.health_bar_animation=this.element.querySelector("#health-bar-animation") as HTMLDivElement
        this.health_bar_amount=this.element.querySelector("#health-bar-amount") as HTMLSpanElement

        this.boost_bar_container=this.element.querySelector("#boost-bar-container") as HTMLDivElement
        this.boost_bar_interior=this.element.querySelector("#boost-bar") as HTMLDivElement
        this.boost_bar_animation=this.element.querySelector("#boost-bar-animation") as HTMLDivElement
        this.boost_bar_amount=this.element.querySelector("#boost-bar-amount") as HTMLSpanElement

        this.clear()
    }

    override on_update(_dt: number): void {
        if(!this.current_action)return
        const elapsed=(performance.now()-this.current_action.start)/1000
        if(elapsed<this.current_action.delay){
            ShowElement(this.action_container)
            const text=`${Numeric.maxDecimals(this.current_action.delay-elapsed,1)}s`
            if(this.action_text.textContent!==text)this.action_text.textContent=text
        }else{
            this.current_action=undefined
            HideElement(this.action_container)
        }
    }
    override on_destroy(): void {
        this.element.remove()
    }
    render_hand_info(){
        const slot=this.inventory?.hand_slot
        const gun=slot&&slot.count>0&&slot.item?.item_type===GameItemType.gun?slot.item as GunDef:undefined
        if(!gun){
            if(this.hand_key==="")return
            this.hand_key=""
            HideElement(this.hand_info_container)
            return
        }
        const capacity=this.inventory!.extended_capacity?gun.reload?.extended_capacity??gun.reload?.capacity??1:gun.reload?.capacity??1
        const text=`${slot!.ammo??0}/${capacity}`
        const key=`${text}:${gun.ammo_type}`
        if(this.hand_key===key)return
        this.hand_key=key
        this.hand_info_count.textContent=text
        const consume=gun.ammo_type?this.app.resources.get_frame(gun.ammo_type)?.url??"":""
        if((this.hand_info_consume_type.getAttribute("src")??"")!==consume)this.hand_info_consume_type.src=consume
        this.hand_info_consume_type.dataset.item_id=gun.ammo_type??""
        if(consume)ShowElement(this.hand_info_consume_type)
        else HideElement(this.hand_info_consume_type)
        ShowElement(this.hand_info_container)
    }
    render_health(){
        const p=this.health/this.max_health
        this.health_bar_interior.style.width=`${p*100}%`
        this.health_bar_animation.style.width=`${p*100}%`
        this.health_bar_amount.textContent=`${this.health}/${this.max_health}`
        this.health_bar_interior.style.background=this.knocked?"#e33":"linear-gradient(90deg, #fff,#dfdfdf)"
    }
    render_boost(){
        const p=this.max_boost>0?this.boost/this.max_boost:0
        if(p===0){
            HideElement(this.boost_bar_container)
            return
        }
        ShowElement(this.boost_bar_container)
        this.boost_bar_interior.style.width=`${p*100}%`
        this.boost_bar_animation.style.width=`${p*100}%`
        this.boost_bar_amount.textContent=`${this.boost}/${this.max_boost}`
        this.boost_bar_interior.style.backgroundColor=this.boost_def.color
        this.boost_bar_animation.style.backgroundColor=this.boost_def.animation_color
    }
    override on_clear(): void {
        this.inventory=undefined
        this.hand_key=""
        this.hand_info_count.textContent=""
        this.hand_info_consume_type.removeAttribute("src")
        HideElement(this.hand_info_consume_type)
        HideElement(this.hand_info_container)

        this.current_action=undefined
        this.action_text.textContent=""
        HideElement(this.action_container)

        this.knocked=false
        this.health=100
        this.max_health=100

        this.boost=0
        this.max_boost=0
        this.boost_def=this.app.definitions.boosts.getFromNumber(1)

        this.render_health()
        this.render_boost()
    }
}
