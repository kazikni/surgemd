import { HideElement, InputActionEvent, InputEventType, ShowElement, UIModule } from "common/engine/web.ts";
import { ColorM, Rect, v2, Vec2 } from "common/engine/core.ts";
import { type Application } from "../main/app.ts";
import { type GameScene } from "../instances/gel.ts";

export interface MinimapLayer{
    zIndex:number
    visible?:boolean
    draw(ctx:CanvasRenderingContext2D,ui:AdditionalInfoUI):void
}

export interface MinimapIcon{
    name:string
    value:string
    images:Record<number,HTMLImageElement>
    images_promise:Record<number,Promise<HTMLImageElement>>
}

export type AdditionalInfoSection="side"|"top"|"bottom"

export class AdditionalInfoUI extends UIModule<Application>{
    container!:HTMLDivElement
    sections!:Record<AdditionalInfoSection,HTMLDivElement>

    canvas!:HTMLCanvasElement
    ctx!:CanvasRenderingContext2D

    icons:MinimapIcon[]=[]
    icons_name:Record<string,MinimapIcon>={}
    minimap_layers:MinimapLayer[]=[]

    visible:boolean=true
    fullscreen:boolean=false

    view_size:number=30
    view_step:number=1.25
    view_min:number=15
    view_max:number=300

    center:Vec2=v2.zero()
    scale:number=1
    base_scale:number=1
    unit:number=1
    view:Rect={min:v2.zero(),max:v2.zero()}

    constructor(public scene:GameScene){
        super()
    }


    async load_icons(){
        let base="/assets/img/menu/gui/map/"
        await this.load_icon("normal",base+"map_icon_normal.svg")
        await this.load_icon("other",base+"map_icon_other.svg")
        await this.load_icon("downed",base+"map_icon_downed.svg")
        await this.load_icon("dead",base+"map_icon_dead.svg")
        await this.load_icon("drone",base+"map_icon_drone.svg")
        await this.load_icon("danger",base+"map_icon_danger.svg")

        base="/assets/img/menu/gui/map/"
        await this.load_icon("ping_airdrop",base+"ping_airdrop.svg")
        await this.load_icon("ping_alert",base+"ping_alert.svg")
        await this.load_icon("ping_here",base+"ping_here.svg")
        await this.load_icon("ping_heal",base+"ping_heal.svg")
        await this.load_icon("ping_gift",base+"ping_gift.svg")
    }
    async load_icon(id:string,path:string){
        const icon:MinimapIcon={
            name:id,
            value:(await (await fetch(path)).text()),
            images:{},
            images_promise:{}
        }
        this.icons.push(icon)
        this.icons_name[id]=icon
    }
    get_icon(id:string|number,color:number):HTMLImageElement|undefined{
        const icon=typeof id==="string"?this.icons_name[id]:this.icons[id]
        if(!icon||icon.images_promise[color]!==undefined)return
        if(icon.images[color])return icon.images[color]

        icon.images_promise[color]=new Promise((resolve)=>{
            const fill=ColorM.number2hex(color)
            const stroke=ColorM.number2hex(ColorM.number_mul_hsv(color,-3,undefined,0.5))
            const image=new Image()
            image.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(icon.value.replaceAll("var(--image-fill)",fill).replaceAll("var(--image-stroke)",stroke))
            image.onload=()=>resolve(image)
        })
        icon.images_promise[color].then((v)=>{
            icon.images[color]=v
            delete icon.images_promise[color]
        })
    }

    action_listener=(e:InputActionEvent)=>{
        if(this.app.scene!==this.scene||!this.scene.can_act)return
        switch(e.action){
            case "toggle_full_device":
                this.toggle_fullscreen()
                break
            case "toggle_hide_device":
                this.visible=!this.visible
                break
        }
    }

    override on_init():void{
        this.load_icons()

        this.container=document.body.querySelector("#top-right-container") as HTMLDivElement
        this.sections={
            side:this.container.querySelector("#additional-info-1") as HTMLDivElement,
            top:this.container.querySelector("#additional-info-2") as HTMLDivElement,
            bottom:this.container.querySelector("#additional-info-3") as HTMLDivElement,
        }
        this.canvas=this.container.querySelector("#ui-map") as HTMLCanvasElement
        this.ctx=this.canvas.getContext("2d")!
        this.canvas.addEventListener("pointerdown",()=>{
            if(!this.fullscreen)this.toggle_fullscreen()
        })
        this.app.input.listener.on(InputEventType.ActionDown,this.action_listener)
        HideElement(this.canvas)
        for(const s of Object.values(this.sections))HideElement(s)
    }
    override on_destroy():void{
        this.app.input.listener.off(InputEventType.ActionDown,this.action_listener)
    }
    override on_clear():void{
        this.toggle_fullscreen(false)
    }
    override on_signal(_signal:string,_content:unknown):void{
    }

    add_item(section:AdditionalInfoSection,element:HTMLElement,order:number=0){
        const parent=this.sections[section]
        element.dataset.order=order.toString()
        for(const child of Array.from(parent.children) as HTMLElement[]){
            if(child!==element&&Number(child.dataset.order??0)>order){
                parent.insertBefore(element,child)
                return
            }
        }
        parent.appendChild(element)
    }
    remove_item(element:HTMLElement){
        element.remove()
    }

    add_layer(layer:MinimapLayer){
        if(this.minimap_layers.includes(layer))return
        this.minimap_layers.push(layer)
        this.minimap_layers.sort((a,b)=>a.zIndex-b.zIndex)
    }
    remove_layer(layer:MinimapLayer){
        const i=this.minimap_layers.indexOf(layer)
        if(i!==-1)this.minimap_layers.splice(i,1)
    }

    toggle_fullscreen(value:boolean=!this.fullscreen){
        this.fullscreen=value
        if(!value){
            this.canvas.style.width=""
            this.canvas.style.height=""
        }
    }
    zoom_in(){
        this.view_size=Math.max(this.view_min,this.view_size/this.view_step)
    }
    zoom_out(){
        this.view_size=Math.min(this.view_max,this.view_size*this.view_step)
    }
    to_world(client:Vec2):Vec2{
        const rect=this.canvas.getBoundingClientRect()
        const sx=this.canvas.width/Math.max(rect.width,1)
        const sy=this.canvas.height/Math.max(rect.height,1)
        return v2(
            ((client.x-rect.left)*sx-this.canvas.width/2)/this.scale+this.center.x,
            ((client.y-rect.top)*sy-this.canvas.height/2)/this.scale+this.center.y
        )
    }

    override on_update(_dt:number):void{
        for(const s of Object.values(this.sections)){
            const used=(Array.from(s.children) as HTMLElement[]).some((c)=>c.style.display!=="none")
            if(used)ShowElement(s)
            else HideElement(s)
        }
        this.update_minimap()
    }
    update_minimap(){
        const map=this.scene.map
        if(!(this.visible||this.fullscreen)||!map?.minimap.enabled||this.minimap_layers.length===0){
            HideElement(this.canvas)
            return
        }
        this.canvas.classList.toggle("fullscreen",this.fullscreen)

        if(this.fullscreen){
            const width=`${45*Math.max(map.size.x/Math.max(map.size.y,1),0)}vw`
            if(this.canvas.style.width!==width)this.canvas.style.width=width
            if(this.canvas.style.height!=="45vw")this.canvas.style.height="45vw"
        }

        const dpr=Math.min(self.devicePixelRatio||1,2)
        const w=Math.max(1,Math.round(this.canvas.clientWidth*dpr))
        const h=Math.max(1,Math.round(this.canvas.clientHeight*dpr))
        if(this.canvas.width!==w||this.canvas.height!==h){
            this.canvas.width=w
            this.canvas.height=h
        }

        if(this.fullscreen){
            this.scale=Math.min(w/Math.max(map.size.x,1),h/Math.max(map.size.y,1))
            this.center=v2.scale(map.size,0.5)
            this.unit=this.base_scale/this.scale
        }else{
            this.scale=h/this.view_size
            this.base_scale=this.scale
            this.center=v2.clone(this.scene.camera.position)
            this.unit=1
        }
        const half=v2(w/2/this.scale,h/2/this.scale)
        this.view={min:v2.sub(this.center,half),max:v2.add(this.center,half)}

        const ctx=this.ctx
        ctx.setTransform(1,0,0,1,0,0)
        ctx.clearRect(0,0,w,h)
        ctx.setTransform(this.scale,0,0,this.scale,w/2-this.center.x*this.scale,h/2-this.center.y*this.scale)
        for(const layer of this.minimap_layers){
            if(layer.visible===false)continue
            ctx.save()
            layer.draw(ctx,this)
            ctx.restore()
        }
        ctx.setTransform(1,0,0,1,0,0)

        ShowElement(this.canvas)
    }
}
