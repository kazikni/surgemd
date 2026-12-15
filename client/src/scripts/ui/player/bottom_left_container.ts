import { HideElement, ShowElement, UIModule } from "common/engine/web.ts";
import { BoostDef } from "common/scripts/definitions/player/boosts.ts";
import { Numeric } from "common/engine/core.ts";
import { type Application } from "../../main/app.ts";
import { SelfStateUpdate } from "../../instances/objects/human/active_human.ts";
import { ClientInventory } from "../../instances/objects/human/inventory.ts";
import { GameItemType } from "common/scripts/definitions/utils.ts";
import { GunDef } from "common/scripts/definitions/items/guns.ts";

export class BottomLeftModule extends UIModule<Application>{
    container!:HTMLDivElement

    hand_info_container!:HTMLDivElement
    hand_info_count!:HTMLSpanElement
    hand_info_consume_type!:HTMLImageElement
    last_consume_type?:string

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

    inventory!:ClientInventory

    override on_signal(signal: string, content: SelfStateUpdate): void {
        if(signal==="self_state"){
            const knocked=content.human.knocked
            if(this.health!==content.health||this.max_health!==content.max_health||this.knocked!==knocked){
                this.health=content.health
                this.max_health=content.max_health
                this.knocked=knocked
                this.render_health()
            }
            if(this.boost!==content.boost||this.max_boost!==content.max_boost||this.boost_def.id_number===content.boost_def){
                this.boost=content.boost
                this.max_boost=content.max_boost
                this.boost_def=this.app.definitions.boosts.getFromNumber(content.boost_def)
                this.render_boost()
            }
            this.inventory=content.inventory
            this.render_hand_info()
            if(content.dirty.action){
                if(content.action!==undefined){
                    this.current_action = {
                        delay:content.action,
                        start:performance.now(),
                    }
                }else{
                    this.current_action = undefined
                    HideElement(this.action_container)
                }
            }
            
        }
    }
    override on_init(): void {
        this.container=document.createElement("div")
        this.container.id="bottom-left-container"
        this.container.innerHTML=`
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
        this.root.parent.appendChild(this.container)

        this.hand_info_container=this.container.querySelector("#hand-info") as HTMLDivElement
        this.hand_info_count=this.container.querySelector("#hand-info-count") as HTMLDivElement
        this.hand_info_consume_type=this.container.querySelector("#hand-info-consume-type") as HTMLImageElement
        this.hand_info_consume_type.onclick=(e)=>{
            const def=this.app.definitions.game_items.keysString[this.hand_info_consume_type.dataset.item_id as string]
            if(!def)return
            //this..push({type:InputActionType.emote,id:this.app.definitions.game_objects.keysString[this.hand_info_consume_type.dataset.item_id as string]})
        }

        this.action_container = this.container.querySelector("#action-info") as HTMLDivElement
        this.action_text = this.container.querySelector("#action-info-delay") as HTMLSpanElement
        HideElement(this.action_container)

        this.health_bar_container=this.container.querySelector("#health-bar-container") as HTMLDivElement
        this.health_bar_interior=this.container.querySelector("#health-bar") as HTMLDivElement
        this.health_bar_animation=this.container.querySelector("#health-bar-animation") as HTMLDivElement
        this.health_bar_amount=this.container.querySelector("#health-bar-amount") as HTMLSpanElement

        this.boost_bar_container=this.container.querySelector("#boost-bar-container") as HTMLDivElement
        this.boost_bar_interior=this.container.querySelector("#boost-bar") as HTMLDivElement
        this.boost_bar_animation=this.container.querySelector("#boost-bar-animation") as HTMLDivElement
        this.boost_bar_amount=this.container.querySelector("#boost-bar-amount") as HTMLSpanElement

        this.clear()
    }
    
    override on_update(dt: number): void {
        if(this.current_action){
            const elapsed = (performance.now()-this.current_action.start)/1000
            if (elapsed < this.current_action.delay) {
                ShowElement(this.action_container)
                this.action_text.innerText = `${Numeric.maxDecimals(this.current_action.delay - elapsed, 1)}s`
            } else {
                this.current_action = undefined
                HideElement(this.action_container)
            }
        }
    }
    override on_destroy(): void {
        this.container.remove()
    }
    render_hand_info(){
        const slot=this.inventory.hand_slots[this.inventory.hand_index]
        if(slot?.item&&slot.item.item_type!==GameItemType.melee){
            this.hand_info_container.style.visibility=""
            this.hand_info_container.style.display=""
            this.hand_info_count.innerText=`${slot.ammo}/${(this.inventory.extended_capacity?(slot.item as GunDef).reload?.extended_capacity??(slot.item as GunDef).reload?.capacity??1:(slot.item as GunDef).reload?.capacity)}`

            const consume=(slot.item as GunDef).ammo_type
            if(this.last_consume_type!==consume&&consume){
                this.last_consume_type=consume
                this.hand_info_consume_type.src=this.app.resources.get_frame(consume).url!
                this.hand_info_consume_type.style.display=""
                this.hand_info_consume_type.dataset.item_id=consume
            }
        }else{
            this.hand_info_container.style.visibility="hidden"
            this.hand_info_container.style.display="none"
            this.last_consume_type=undefined
        }
        
    }
    render_health(){
        const p=this.health/this.max_health
        this.health_bar_interior.style.width =`${p*100}%`
        this.health_bar_animation.style.width=`${p*100}%`
        this.health_bar_amount.innerText=`${this.health}/${this.max_health}`
        this.health_bar_interior.style.background=this.knocked?"#e33":"linear-gradient(90deg, #fff,#dfdfdf)"
    }
    render_boost(){
        const p=this.boost/this.max_boost
        if(p===0){
            HideElement(this.boost_bar_container)
        }else{
            ShowElement(this.boost_bar_container)
            this.boost_bar_interior.style.width =`${p*100}%`
            this.boost_bar_animation.style.width =`${p*100}%`
            this.boost_bar_amount.innerText=`${this.boost}/${this.max_boost}`
            this.boost_bar_interior.style.backgroundColor=this.boost_def.color
            this.boost_bar_animation.style.backgroundColor=this.boost_def.animation_color
        }
    }
    override on_clear(): void {
        this.hand_info_count.innerText = ""
        this.hand_info_consume_type.src = ""
        this.hand_info_consume_type.style.display = "none"
        this.hand_info_container.style.visibility = "hidden"
        this.hand_info_container.style.display = "none"

        this.current_action = undefined
        this.action_text.innerText = ""
        HideElement(this.action_container)

        this.knocked=false

        this.health=100
        this.max_health=100

        this.boost=0
        this.max_boost=0
        this.boost_def=this.app.definitions.boosts.getFromNumber(1)

        this.health_bar_interior.style.width = "100%"
        this.health_bar_animation.style.width = "100%"
        this.health_bar_amount.innerText = "100/100"
        this.health_bar_interior.style.background="linear-gradient(90deg, #fff,#dfdfdf)"

        this.boost_bar_interior.style.width="0%"
        this.boost_bar_animation.style.width="0%"
        this.boost_bar_interior.style.backgroundColor = this.boost_def.color
        this.boost_bar_amount.innerText = "0/100"
    }
}