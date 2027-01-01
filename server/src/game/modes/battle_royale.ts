import { type DamageParams } from "../instances/objects/projectile/projectile.ts";
import { Stream, v2, Vec2 } from "common/engine/core.ts";
import { BRMapDef } from "../maps/base.ts";
import { get_map_def } from "../maps/maps.ts";
import { type DeadzoneConfig, DefaultDeadzone, type SI_Deadzone } from "../instances/gelo/deadzone.ts";
import { SI_GameMap } from "../instances/gelo/map.ts";
import { type Human } from "../instances/objects/human/human.ts";
import { type SI_Ambient } from "../instances/gelo/ambient/ambient.ts";
import { ModeManager } from "./mode_manager.ts";
import { type Group } from "./teams.ts";
import { LivingPlayersManager } from "../players/living_players.ts";
import { DefaultHumanStatus, type HumanStatus } from "../instances/objects/human/status.ts";
import { DamageReason } from "common/scripts/definitions/utils.ts";
import { human_events } from "../instances/objects/human/events.ts";

export interface BattleRoyaleSettings{
    join_time?:number
    teams?:number
    group_size?:number
    group_spawn?:boolean
    feed?:boolean
    deadzone?:DeadzoneConfig|false
    players?:{
        limit?:number
    }
    map?:{
        def?:BRMapDef|string
        seed?:number
    }
}
export interface BattleRoyaleStatus extends HumanStatus{
    rank:number
}
export class BattleRoyale extends ModeManager<BattleRoyaleSettings>{
    deadzone?:SI_Deadzone

    living!:LivingPlayersManager<BattleRoyaleStatus>

    override on_init(){
        this.settings.players??={}
        this.settings.players.limit??=100
        this.living=new LivingPlayersManager(this,()=>({...DefaultHumanStatus(),rank:0}))
        this.living.init(this.settings.group_size,this.settings.teams)

        this.make_info("general_info","player_info")
        if(this.settings.feed??true)this.make_info("feed")
    }
    override on_initialized(){
        const config=this.settings.deadzone
        if(config===false)return
        this.deadzone=this.scene.make_gelo("deadzone") as SI_Deadzone
        this.deadzone.config={...DefaultDeadzone,...config}
        if(this.deadzone.config.stages)this.deadzone.stages=this.deadzone.config.stages
        this.scene.gelo.registry(this.deadzone)
    }

    override get_living_humans():Human[]{
        return this.living.living
    }
    override can_join():boolean{
        if(!super.can_join())return false
        const limit=this.settings.players?.limit
        return limit===undefined||this.living.count<limit
    }
    override can_start():boolean{
        return this.get_living_sides().size>1
    }
    override on_human_leave(h:Human){
        if(this.started){
            h.die({amount:h.health.value,position:h.position,reason:DamageReason.Disconnect})
            return
        }
        this.living.remove(h)
        super.on_human_leave(h)
    }
    override on_human_spawn(h:Human){
        this.living.add(h)
        if(!this.can_join())this.close()
    }
    override on_human_join(h:Human){
        this.update_name(h)
        h.on(human_events.preset,()=>this.update_name(h))
    }
    override on_start(){
        this.deadzone?.start()
        this.app.clock.add_timeout(()=>{
            if(!this.destroyed)this.close()
        },this.settings.join_time??90)
    }
    override net_update(){
        super.net_update()
        this.living.net_update()
    }
    override destroy(){
        super.destroy()
        this.living.clear()
    }
    override encode_checkpoint(stream:Stream){
        super.encode_checkpoint(stream)
        this.living.encode_checkpoint(stream)
    }
    override decode_checkpoint(stream:Stream){
        super.decode_checkpoint(stream)
        this.living.decode_checkpoint(stream,(id)=>this.scene.objects.get_object(id) as Human|undefined)
    }
    override on_human_die(h:Human,params:DamageParams){
        const p=this.living.of(h)
        if(p)p.status.rank=this.living.count+1
        super.on_human_die(h,params)
        this.living.on_die(h,params)
    }
    override on_finish(winners:Human[]){
        for(const w of winners){
            const h=this.living.of(w)
            if(!h)continue
            h.status.rank=1
            h.add_status("score",this.rules.score.win)
        }
        super.on_finish(winners)
    }
    override check_finish(){
        if(!this.started||this.finished)return
        const sides=this.get_living_sides()
        if(sides.size<=1){
            this.finish(sides.size===1?[...sides.values()][0]:[])
        }
    }
    override get_spawn_position(h:Human):Vec2|undefined{
        const g=this.living.groups?.of(h)
        if(g&&(this.settings.group_spawn??true)){
            const ally=g.choose_human(h)
            if(ally)return ally.position
        }
        if(this.started&&this.deadzone&&this.deadzone.stage_index>2){
            const dz=this.deadzone
            return this.scene.map.get_random_position(h.base_collider,h.id,h.layer,this.spawn_mode,(_c,map)=>v2.add(map.random.random_in_circle(dz.radius*0.8),dz.position))
        }
        return super.get_spawn_position(h)
    }

    override can_knock(h:Human):boolean{
        if(this.rules.humans.knock_enabled)return true
        if(this.living.groups?.of(h)?.can_knock(h))return true
        if(this.living.teams?.of(h)?.can_knock(h))return true
        return false
    }
    override is_ally(a:Human,b:Human):boolean{
        const ga=this.living.groups?.of(a)
        if(ga&&ga===this.living.groups?.of(b))return true
        const ta=this.living.teams?.of(a)
        if(ta&&ta===this.living.teams?.of(b))return true
        return false
    }
    override get_allies(h:Human):Human[]{
        return this.living.groups?.of(h)?.humans.filter((a)=>a!==h)??[]
    }
    override get_group(h:Human):Group|undefined{
        return this.living.groups?.of(h)
    }
    override get_color(h:Human):number|undefined{
        return this.living.groups?.color_of(h)
    }
    get_side(h:Human):object|undefined{
        return this.living.teams?.of(h)??this.living.groups?.of(h)
    }
    get_living_sides():Map<object,Human[]>{
        const sides=new Map<object,Human[]>()
        for(const h of this.living.living){
            const side:object=this.get_side(h)??h
            if(!sides.has(side))sides.set(side,[])
            sides.get(side)!.push(h)
        }
        return sides
    }
    override async generate_map():Promise<void>{
        const map=this.scene.make_gelo("gamemap") as SI_GameMap
        this.scene.map=map
        this.scene.gelo.registry(map)
        const def=get_map_def(this.settings.map?.def) as BRMapDef
        map.generate(def,this.settings.map?.seed)

        const a=this.scene.gelo.registry(this.scene.make_gelo("ambient")!) as unknown as SI_Ambient
        a.set_config(def.ambient??{})
    }
}
