import { gel_events, type Stream } from "common/engine/core.ts";
import { type ComponentDef } from "common/scripts/definitions/main/instances.ts";
import { type Human } from "../instances/objects/human/human.ts";
import { type HumanStatus, status_human, type StatusHuman } from "../instances/objects/human/status.ts";
import { Group, GroupsManager, Team, TeamsManager } from "../modes/teams.ts";
import { type ModeManager } from "../modes/mode_manager.ts";
import { DamageParams } from "../instances/objects/projectile/projectile.ts";
import { human_events } from "../instances/objects/human/events.ts";

export class LivingPlayersManager<S extends HumanStatus=HumanStatus>{
    humans:StatusHuman<S>[]=[]
    private component:ComponentDef<StatusHuman<S>>

    teams?:TeamsManager
    groups?:GroupsManager

    mode:ModeManager
    constructor(mode:ModeManager,create_status:()=>S){
        this.mode=mode
        this.component=status_human(create_status)
    }

    get living():StatusHuman<S>[]{
        return this.humans.filter((h)=>!h.dead&&!h.destroyed)
    }
    get count():number{
        return this.living.length
    }

    init(group_size:number=1,teams:number=0){
        if(teams>1){
            this.teams=new TeamsManager()
            for(let i=0;i<teams;i++)this.teams.add_team()
        }
        if(group_size>1)this.groups=new GroupsManager(group_size)
    }
    add(human:Human):StatusHuman<S>{
        const h=human as StatusHuman<S>
        if(!this.groups?.of(h))this.put_on_side(h)
        if(this.humans.includes(h))return h
        h.add_component(this.component)

        h.on(human_events.damaged,()=>this.group_dirty(h))
        h.on(human_events.side_effect,()=>this.group_dirty(h))
        h.on(human_events.help_up,()=>this.group_dirty(h))
        h.on(human_events.knocked,()=>this.group_dirty(h))
        h.on(human_events.die,()=>this.group_dirty(h))
        h.on(human_events.revive,()=>this.group_dirty(h))

        let health=h.health.value
        let boost=h.boost.value
        h.on(gel_events.tick,()=>{
            if(h.health.value===health&&h.boost.value===boost)return
            health=h.health.value
            boost=h.boost.value
            this.group_dirty(h)
        })

        this.humans.push(h)
        return h
    }
    group_dirty(h:Human){
        const group=this.groups?.of(h)
        if(group)group.dirty=true
    }
    remove(human:Human){
        const idx=this.humans.indexOf(human as StatusHuman<S>)
        if(idx!==-1)this.humans.splice(idx,1)
        this.teams?.of(human)?.remove_human?.(human)
        this.groups?.of(human)?.remove_human?.(human)
    }


    put_on_side(h:Human,team?:Team){
        if(this.teams){
            team??=this.teams.of(h)??this.teams.smallest()
            team?.add_human(h)
        }
        this.groups?.put(h,team?.id??0)
    }

    of(human:Human):StatusHuman<S>|undefined{
        return this.humans.find((h)=>h===human)
    }
    clear(){
        this.humans.length=0
        this.teams?.reset?.()
        this.groups?.reset?.()
    }

    net_update(){
        this.teams?.net_update()
        this.groups?.net_update()
    }

    on_die(h:Human,params:DamageParams){
        this.groups?.of(h)?.clear_knocked()
        this.teams?.of(h)?.clear_knocked()
    }

    encode_checkpoint(stream:Stream){
        stream.write_array(this.humans,(h)=>{
            stream.write_id(h.id)
            stream.write_any(h.status,2,2)
        },2)

        const membership=(m?:TeamsManager<any>)=>{
            stream.write_array(m?.teams??[],(t:Team)=>{
                stream.write_uint16(t.id)
                stream.write_uint16((t as Group).team??0)
                stream.write_array(t.humans,(h:Human)=>stream.write_id(h.id),2)
            },2)
        }
        membership(this.teams)
        membership(this.groups)
    }
    decode_checkpoint(stream:Stream,get_human:(id:number)=>Human|undefined){
        this.clear()
        stream.read_array(()=>{
            const human=get_human(stream.read_id())
            const status=stream.read_any(2,2) as S
            if(human)this.add(human).status=status
        },2)
        const membership=(m?:TeamsManager<any>)=>{
            m?.reset()
            stream.read_array(()=>{
                const id=stream.read_uint16()
                const team=stream.read_uint16()
                let t=m?.get(id)
                if(m&&!t){
                    t=m.add_team()
                    t.id=id
                }
                if(t instanceof Group)t.team=team
                stream.read_array(()=>{
                    const h=this.mode.scene.objects.get_object(stream.read_id()) as Human|undefined
                    if(h&&t)t.add_human(h)
                },2)
            },2)
        }
        membership(this.teams)
        membership(this.groups)
    }
}
