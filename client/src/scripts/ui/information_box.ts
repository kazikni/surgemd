import { HideElement, InputManager, Key, ShowElement, type Sound, UIModule } from "common/engine/web.ts";
import { type Application } from "../main/app.ts";
import { type PlayScene } from "../scenes/play/scene.ts";
import { type GameObject } from "../instances/gel.ts";
import { is_mobile } from "../main/config.ts";
import { type Human } from "../instances/objects/human/human.ts";
import { GameItemType } from "common/scripts/definitions/utils.ts";
import { type BottomLeftModule } from "./player/bottom_left_container.ts";
import { type CC_GeneralInfo } from "../instances/gelo/general_info.ts";
import { type FeedMessage, FeedMessageType } from "common/scripts/net/feed.ts";

export interface InformationMessage{
    msg:string
    id?:number
    sound?:Sound
    time?:number
}

export interface HelpHint{
    action:string
    text:string
    condition:(scene:PlayScene)=>boolean
    elem?:HTMLDivElement
    key?:string
}

function holding(scene:PlayScene,type:GameItemType):boolean{
    const h=scene.active as unknown as Human|undefined
    return !!h&&!h.destroyed&&!h.dead&&!h.downed&&h.hand?.item_type===type
}

export const HelpHints:HelpHint[]=[
    {action:"interact",text:"keybinds.interact",condition:(s)=>s.ui.information_box.target!==undefined},
    {action:"reload",text:"keybinds.reload",condition:(s)=>holding(s,GameItemType.gun)},
    {action:"cancel",text:"keybinds.cancel",condition:(s)=>(s.ui.modules_id["h_bottomleftcontainer"] as BottomLeftModule|undefined)?.current_action!==undefined},
]

export class InformationBoxUI extends UIModule<Application>{
    container!:HTMLDivElement
    killbox!:HTMLDivElement
    interaction!:HTMLDivElement
    help!:HTMLDivElement
    hints:HelpHint[]=HelpHints.map((h)=>({...h}))

    queue:InformationMessage[]=[]
    time:number=0

    target?:GameObject
    target_msg:string=""
    target_key:string=""

    constructor(public scene:PlayScene){
        super()
    }
    on_init(){
        this.container=document.body.querySelector("#information-box-container") as HTMLDivElement
        this.killbox=this.container.querySelector("#information-killbox") as HTMLDivElement
        this.interaction=this.container.querySelector("#information-interaction") as HTMLDivElement
        this.help=document.querySelector("#help-gui") as HTMLDivElement
        this.clear()
    }

    push_message(m:InformationMessage){
        if(m.id!==undefined)this.queue=this.queue.filter((q,i)=>i===0&&this.time>0||q.id!==m.id)
        if(this.queue.length===0)this.time=0
        this.queue.push(m)
    }

    action_key(action:string):string{
        if(is_mobile)return ""
        const key=this.app.input.actions[action]?.keys[0]
        return key===undefined?"":InputManager.key_name(key)
    }
    render_help(){
        if(is_mobile)return
        for(const h of this.hints){
            const key=h.condition(this.scene)?this.action_key(h.action):""
            if(key===h.key)continue
            h.key=key
            if(!key){
                h.elem?.remove()
                h.elem=undefined
                continue
            }
            if(!h.elem){
                h.elem=document.createElement("div")
                h.elem.classList.add("help-hint")
                this.help.appendChild(h.elem)
            }
            h.elem.innerHTML=`<span class="information-key">${key}</span><span class="information-message">${this.app.translation.get(h.text)}</span>`
        }
    }
    render_interaction(){
        const msg=this.target&&!this.target.destroyed?this.target.interaction_message():""
        const key=msg?this.action_key("interact"):""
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

    push_kill(m:FeedMessage){
        if(m.killer===undefined||m.killer!==this.scene.active_id||m.victim===m.killer)return
        const victim=(this.scene.gelo.name_id["general_info"] as CC_GeneralInfo|undefined)?.names.get(m.victim)?.name_html
        if(victim===undefined)return
        const tr=this.app.translation
        if(m.type===FeedMessageType.Knock){
            this.push_message({msg:tr.get("infobox.knock",{victim})})
            return
        }
        const kills=m.kills===undefined?"":`<p id="infobox-kills">${tr.get("infobox.kills",{kills:m.kills.toString()})}</p>`
        this.push_message({msg:tr.get("infobox.kill",{victim})+kills})
    }
    on_signal(signal:string,content:unknown){
        if(signal==="feed_message"){
            this.push_kill(content as FeedMessage)
            return
        }
        if(signal!=="interaction")return
        this.target=content as GameObject|undefined
        this.render_interaction()
    }
    on_update(dt:number){
        if(this.target)this.render_interaction()
        this.render_help()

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
        for(const h of this.hints){
            h.elem=undefined
            h.key=undefined
        }
        this.help.innerHTML=""
        HideElement(this.killbox)
        HideElement(this.interaction)
    }
}
