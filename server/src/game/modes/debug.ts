import { type DamageParams } from "../objects/projectile/projectile.ts";
import { random, v2, Vec2 } from "common/engine/core.ts";
import { type MapDef } from "../maps/base.ts";
import { get_map_def } from "../maps/maps.ts";
import { gelo_instance_type } from "common/scripts/others/constants.ts";
import { type SI_GameMap } from "../gelo/map.ts";
import { type Human } from "../objects/human/human.ts";
import { ModeManager } from "./mode_manager.ts";
import { ServerGELO } from "../main/scene.ts";
import { si_ambient, SI_Ambient } from "../gelo/ambient/ambient.ts";
import { DefaultPlayerStatus, PlayerStatus } from "../players/players.ts";

export interface DebugModeSettings{
    respawn_time?:number
    infinity_ammo?:boolean
    knock_enabled?:boolean
    map?:{
        def?:MapDef|string
        seed?:number
    }
}

export class DebugMode extends ModeManager<PlayerStatus,DebugModeSettings>{
    create_status():PlayerStatus{
        return DefaultPlayerStatus()
    }
    override on_init(){
        this.rules.humans.knock_enabled=this.settings.knock_enabled??false
    }
    override on_start(){
    }
    override can_start():boolean{
        return this.scene.players.count>0
    }
    override on_player_spawn(_p:unknown,h:Human){
        //h.play_momentary(HumanAnimations.getFromString("sit"),{force:true,duration:2})
        //h.app.clock.add_timeout(()=>h.play_momentary(HumanAnimations.getFromString("suicide"),{force:true}),5)
    }
    override on_human_die(h:Human,params:DamageParams){
        super.on_human_die(h,params)
        const p=this.scene.players.of(h)
        if(p)this.respawn_player(p,this.settings.respawn_time??2)
    }
    override get_spawn_position(_h:Human):Vec2|undefined{
        return v2.add(v2.dscale(this.scene.map.size,2),v2(random.float(-2,2),random.float(-2,2)))
    }
    override async generate_map():Promise<void>{
        const map=this.scene.make_gelo(gelo_instance_type.map) as SI_GameMap
        this.scene.map=map
        this.scene.gelo.registry(map,"map")
        const def=get_map_def(this.settings.map?.def??"debug")
        map.generate(def,this.settings.map?.seed)

        const a=this.scene.gelo.registry(new ServerGELO() as unknown as SI_Ambient) as SI_Ambient
        a.add_component(si_ambient)
        a.set_config(def.ambient??{})
    }
}
