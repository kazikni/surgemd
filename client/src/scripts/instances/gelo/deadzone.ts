import { CircleCollider2D, Color, ColorM, ease, format_time, gel_events, GELComponent, model2d, Numeric, Stream, v2, Vec2 } from "common/engine/core.ts";
import { Graphics2D, HideElement, ShowElement, Sound, SoundController } from "common/engine/web.ts";
import { DeadzoneState, zIndexes } from "common/scripts/others/constants.ts";
import { GameGELO } from "../gel.ts";
import { type MinimapLayer } from "../../ui/additional_info.ts";
import { ComponentDef } from "common/scripts/definitions/main/instances.ts";

export type CC_Deadzone = GameGELO & {
    collider: CircleCollider2D
    state: DeadzoneState
    position: Vec2
    radius: number
    new_position: Vec2
    new_radius: number
    timer: number
    duration: number
    time_speed: number
    aspect: number

    set_current(state:DeadzoneState,position:Vec2,radius:number):void

    sprite: Graphics2D
    color: Color

    ambience_controller: SoundController
    ambience_sound: Sound
    ambience_sound_offset: number

    v_old_radius?: number
    v_old_position?: Vec2
    v_old_state?: DeadzoneState

    minimap_layer: MinimapLayer
    info: {
        element: HTMLDivElement
        timer: HTMLSpanElement
        icon: HTMLImageElement
        text: string
        state?: DeadzoneState
    }
    update_info():void
}

export const cc_deadzone: ComponentDef<CC_Deadzone> = {
    id_string: "cc_deadzone",

    events: {
        [gel_events.bind]: function () {
            this.name_id="deadzone"
            this.state=DeadzoneState.Deenabled
            this.position=v2.zero()
            this.radius=100
            this.new_position=v2.zero()
            this.new_radius=100
            this.timer=0
            this.duration=0
            this.time_speed=1
            this.collider=new CircleCollider2D(this.position,this.radius)

            this.sprite = new Graphics2D()
            this.sprite.propertys={"all_layers":true}
            this.sprite.layer=999
            this.sprite.zIndex = zIndexes.Deadzone

            this.color = ColorM.hex("#21f2")

            this.minimap_layer={
                zIndex:1,
                draw:(ctx,ui)=>{
                    if(this.state===DeadzoneState.Deenabled)return
                    const color=ColorM.rgba2hex(this.color)
                    ctx.beginPath()
                    ctx.rect(ui.view.min.x,ui.view.min.y,ui.view.max.x-ui.view.min.x,ui.view.max.y-ui.view.min.y)
                    ctx.arc(this.position.x,this.position.y,Math.max(this.radius,0),0,Math.PI*2,true)
                    ctx.fillStyle=color
                    ctx.fill("evenodd")

                    ctx.lineWidth=0.4*ui.unit
                    ctx.beginPath()
                    ctx.arc(this.position.x,this.position.y,Math.max(this.radius,0),0,Math.PI*2)
                    ctx.strokeStyle=color.substring(0,7)
                    ctx.stroke()

                    ctx.beginPath()
                    ctx.arc(this.new_position.x,this.new_position.y,Math.max(this.new_radius,0),0,Math.PI*2)
                    ctx.strokeStyle="#ffffff88"
                    ctx.stroke()

                    if(this.state!==DeadzoneState.Waiting&&this.state!==DeadzoneState.Advancing)return
                    const from=ui.scene.camera.position
                    if(v2.distance(from,this.new_position)<0.5)return
                    ctx.beginPath()
                    ctx.moveTo(from.x,from.y)
                    ctx.lineTo(this.new_position.x,this.new_position.y)
                    ctx.lineWidth=0.4*ui.unit
                    ctx.strokeStyle=this.app.get_theme_color("primary")
                    ctx.stroke()
                }
            }

            const element=document.createElement("div")
            element.id="deadzone-info"
            element.innerHTML=`<span id="deadzone-info-timer"></span><span id="deadzone-info-state"></span><img draggable="false" id="deadzone-info-icon">`
            this.info={
                element,
                timer:element.querySelector("#deadzone-info-timer") as HTMLSpanElement,
                icon:element.querySelector("#deadzone-info-icon") as HTMLImageElement,
                text:"",
            }
            HideElement(element)
        },

        [gel_events.registry]: function () {
            this.aspect=Math.max(this.scene.map.size.x,this.scene.map.size.y)/100
            this.sprite.initialize(this.scene.camera.ctx)
            this.scene.camera.add_object(this.sprite)

            this.ambience_controller = this.app.sounds.create_controller("ambient",`gelo_${this.net_id}`)
            this.ambience_sound = this.app.resources.get_sound("deadzone_ambience")

            this.set_current(DeadzoneState.Deenabled, v2(0, 0), 10)
            this.scene.ui?.additional_info?.add_layer(this.minimap_layer)
            this.scene.ui?.additional_info?.add_item("top",this.info.element,10)
        },
        [gel_events.unregistry]: function () {
            this.sprite.destroy()
            this.ambience_controller.destroyed = true
            this.scene.ui?.additional_info?.remove_layer(this.minimap_layer)
            this.scene.ui?.additional_info?.remove_item(this.info.element)
        },
        [gel_events.net_decode](stream:Stream){
            const state=stream.read_uint8() as DeadzoneState
            const position=stream.read_pos2()
            const radius=stream.read_float32()
            this.new_position=stream.read_pos2()
            this.new_radius=stream.read_float32()
            this.timer=stream.read_float32()
            this.duration=stream.read_float32()
            this.time_speed=stream.read_float32()
            this.set_current(state,position,radius)
            this.update_info()
        },
        [gel_events.tick]: function (dt: number) {
            if(this.state===DeadzoneState.Waiting||this.state===DeadzoneState.Advancing){
                this.timer=Math.min(this.timer+dt*this.time_speed,this.duration)
            }
            this.update_info()

            this.sprite.position = this.position

            const position = this.sprite.position

            if (
                this.v_old_state !== this.state ||
                !this.v_old_position ||
                this.v_old_position.x !== position.x ||
                this.v_old_position.y !== position.y ||
                this.v_old_radius !== this.radius
            ) {
                this.v_old_state = this.state
                this.v_old_position = v2.clone(position)
                this.v_old_radius = this.radius

                if (this.state === DeadzoneState.Deenabled) {
                    this.sprite.visible = false
                } else {
                    this.sprite.visible = true

                    const rm = ease.quadraticIn(
                        Numeric.clamp(
                            1 - ((this.radius * 1.4) / (this.aspect * 100)),
                            0,
                            1
                        )
                    )

                    const color = ColorM.lerp(
                        ColorM.hex("#00a2ff"),
                        ColorM.hex("#ff0055"),
                        rm
                    )

                    const model = model2d.outlineCircle(
                        this.radius,
                        100000,
                        200
                    )

                    const col = ColorM.clone(color)
                    col.a = 76 + 102 * rm
                    this.color = col

                    this.sprite.ctx.clear()
                    this.sprite.ctx.fill_color = col
                    this.sprite.ctx.fill_model(model)

                    if (this.radius > 0) {
                        const model2 = model2d.outlineCircle(
                            this.radius,
                            0.2,
                            200
                        )

                        this.sprite.ctx.fill_color = col
                        this.sprite.ctx.fill_model(model2)
                    }
                }
            }
        },
    },
    methods: {
        set_current(state:DeadzoneState,position:Vec2,radius:number){
            this.collider.position=position
            this.collider.radius=radius

            this.state=state
            this.position=position
            this.radius=radius
        },
        update_info(){
            const info=this.info
            if(this.state===DeadzoneState.Deenabled){
                HideElement(info.element)
                info.state=this.state
                return
            }
            ShowElement(info.element)
            if(info.state!==this.state){
                info.state=this.state
                info.icon.src=`/assets/img/menu/gui/deadzone/deadzone_state_${this.state}.svg`
            }
            const remaining=Math.max(0,(this.duration-this.timer)/Math.max(this.time_speed,0.0001))
            const text=format_time(Math.ceil(remaining))
            if(text!==info.text){
                info.text=text
                info.timer.textContent=text
            }
        },
    },
}
export const ccn_deadzone:GELComponent<CC_Deadzone>={
    id_string:"ccn_deadzone",
    events:{
        [gel_events.tick]:function(_dt){
            this.sprite.position=this.position
        },
    },
    extensions:[cc_deadzone]
}
