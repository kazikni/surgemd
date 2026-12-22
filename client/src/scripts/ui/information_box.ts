import { HideElement, Key, ShowElement, type Sound, UIModule } from "common/engine/web.ts";
import { type Application } from "../main/app.ts";
import { type PlayScene } from "../scenes/play/scene.ts";
import { type GameObject } from "../instances/gel.ts";
import { is_mobile } from "../main/config.ts";

export interface InformationMessage{
    msg:string
    id?:number
    sound?:Sound
    time?:number
}

function key_name(key:Key):string{
    return Key[key].replace(/^Number_/,"").replaceAll("_"," ")
}

export class InformationBoxUI extends UIModule<Application>{
    container!:HTMLDivElement
    killbox!:HTMLDivElement
    interaction!:HTMLDivElement

    queue:InformationMessage[]=[]
    time:number=0

    target?:GameObject
    target_msg:string=""
    target_key:string=""

    constructor(public scene:PlayScene){
        super()
    }
    on_init(){
        this.container=document.querySelector("#information-box-container") as HTMLDivElement
        this.killbox=this.container.querySelector("#information-killbox") as HTMLDivElement
        this.interaction=this.container.querySelector("#information-interaction") as HTMLDivElement
        this.clear()
    }

    push_message(m:InformationMessage){
        if(m.id!==undefined)this.queue=this.queue.filter((q,i)=>i===0&&this.time>0||q.id!==m.id)
        if(this.queue.length===0)this.time=0
        this.queue.push(m)
    }

    interact_key():string{
        if(is_mobile)return ""
        const key=this.app.input.actions["interact"]?.keys[0]
        return key===undefined?"":key_name(key)
    }
    render_interaction(){
        const msg=this.target&&!this.target.destroyed?this.target.interaction_message():""
        const key=msg?this.interact_key():""
        if(msg===this.target_msg&&key===this.target_key)return
        this.target_msg=msg
        this.target_key=key
        if(!msg){
            HideElement(this.interaction)
            return
        }
        this.interaction.innerHTML=(key?`<span class="information-key">${key}</span>`:"")+`<span class="information-message">${msg}</span>`
        ShowElement(this.interaction)
    }

    on_signal(signal:string,content:unknown){
        if(signal!=="interaction")return
        this.target=content as GameObject|undefined
        this.render_interaction()
    }
    on_update(dt:number){
        if(this.target)this.render_interaction()

        if(this.queue.length===0)return
        const m=this.queue[0]
        if(this.time===0){
            this.killbox.innerHTML=m.msg
            ShowElement(this.killbox)
            if(m.sound)this.app.sounds.play(m.sound,{bus:"ui"})
        }
        this.time+=dt
        if(this.time>=(m.time??(this.queue.length>1?1.5:4))){
            this.time=0
            this.queue.shift()
            if(this.queue.length===0)HideElement(this.killbox)
        }
    }
    on_destroy(){
        this.on_clear()
    }
    on_clear(){
        this.queue.length=0
        this.time=0
        this.target=undefined
        this.target_msg=""
        this.target_key=""
        this.killbox.innerHTML=""
        this.interaction.innerHTML=""
        HideElement(this.killbox)
        HideElement(this.interaction)
    }
}
