import { ColorM } from "common/engine/core.ts";
import { HideElement, ShowElement, UIModule } from "common/engine/web.ts";
import { type CC_GeneralInfo } from "../instances/gelo/general_info.ts";
import { type CC_PlayerInfo, type GroupMember } from "../instances/gelo/player_info.ts";
import { type Application } from "../main/app.ts";
import { type PlayScene } from "../scenes/play/scene.ts";

interface GroupElement{
    container:HTMLDivElement
    health:HTMLDivElement
    boost:HTMLDivElement
    name:HTMLSpanElement
    color:HTMLDivElement

    name_html?:string
    color_number?:number
    knocked?:boolean
    boost_def?:number
}

export class GroupUI extends UIModule<Application>{
    container!:HTMLDivElement
    members=new Map<number,GroupElement>()

    constructor(public scene:PlayScene){
        super()
    }
    on_init(){
        this.container=document.querySelector("#groups-info") as HTMLDivElement
        this.on_clear()
    }

    create_member(id:number):GroupElement{
        const container=document.createElement("div")
        container.className="group-human"
        container.innerHTML=`
<div class="group-info">
    <div class="member-color"></div>
    <span></span>
</div>
<div class="boost-bar-container">
    <div class="boost-bar-bg"></div>
    <div class="boost-bar"></div>
</div>
<div class="health-bar-container">
    <div class="health-bar-bg"></div>
    <div class="health-bar"></div>
</div>`
        this.container.appendChild(container)
        const member:GroupElement={
            container,
            name:container.querySelector("span") as HTMLSpanElement,
            color:container.querySelector(".member-color") as HTMLDivElement,
            boost:container.querySelector(".boost-bar") as HTMLDivElement,
            health:container.querySelector(".health-bar") as HTMLDivElement,
        }
        this.members.set(id,member)
        return member
    }
    update_members(group:GroupMember[]){
        const alive=new Set<number>()
        for(const state of group){
            alive.add(state.id)
            const member=this.members.get(state.id)??this.create_member(state.id)
            member.health.style.width=`${state.health*100}%`
            member.boost.style.width=`${state.boost*100}%`
            if(member.boost_def!==state.boost_def){
                member.boost_def=state.boost_def
                member.boost.style.backgroundColor=this.app.definitions.boosts.getFromNumber(state.boost_def).color
            }
        }
        for(const [id,member] of this.members){
            if(alive.has(id))continue
            member.container.remove()
            this.members.delete(id)
        }
        if(alive.size>0)ShowElement(this.container)
        else HideElement(this.container)
    }

    on_signal(signal:string,content:unknown){
        if(signal==="update_group_members")this.update_members(content as GroupMember[])
        else if(signal==="close")this.on_clear()
    }
    on_update(_dt:number){
        if(this.members.size===0)return
        const names=(this.scene.gelo.name_id["general_info"] as CC_GeneralInfo|undefined)?.names
        const players=(this.scene.gelo.name_id["player_info"] as CC_PlayerInfo|undefined)?.players
        for(const [id,member] of this.members){
            const name=names?.get(id)?.name_html??"unknown"
            if(member.name_html!==name){
                member.name.innerHTML=name
            }
            const player=players?.get(id)
            if(!player)continue
            if(member.color_number!==player.color){
                member.color_number=player.color
                member.color.style.background=ColorM.number2hex(player.color)
            }
            if(member.knocked!==player.knocked){
                member.knocked=player.knocked
                member.health.style.background=player.knocked?"#e33":""
            }
        }
    }
    on_clear(){
        this.members.clear()
        this.container.innerHTML=""
        HideElement(this.container)
    }
    on_destroy(){
        this.on_clear()
    }
}
