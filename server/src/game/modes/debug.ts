import { type DamageParams } from "../instances/objects/projectile/projectile.ts";
import { random, v2, Vec2 } from "common/engine/core.ts";
import { type MapDef } from "../maps/base.ts";
import { get_map_def } from "../maps/maps.ts";
import { type SI_GameMap } from "../instances/gelo/map.ts";
import { type Human } from "../instances/objects/human/human.ts";
import { ModeManager } from "./mode_manager.ts";
import { human_events } from "../instances/objects/human/events.ts";
import { type SI_Ambient } from "../instances/gelo/ambient/ambient.ts";
import { GameOver, GameOverType } from "common/scripts/net/gameover_packet.ts";

export interface DebugModeSettings{
    respawn_time?:number
    infinity_ammo?:boolean
    knock_enabled?:boolean
    map?:{
        def?:MapDef|string
        seed?:number
    }
}

export class DebugMode extends ModeManager<DebugModeSettings>{
    override on_init(){
        this.rules.humans.knock_enabled=this.settings.knock_enabled??false
        this.make_info("general_info","player_info")
    }
    override on_start(){
    }
    override can_start():boolean{
        return this.app.players.living.length>0
    }
    override on_human_spawn(_h:Human){
        //h.play_momentary(HumanAnimations.getFromString("sit"),{force:true,duration:2})
        //h.app.clock.add_timeout(()=>h.play_momentary(HumanAnimations.getFromString("suicide"),{force:true}),5)
    }
    override on_human_join(h:Human){
        this.update_name(h)
        h.on(human_events.preset,()=>this.update_name(h))
    }
    override on_finish_action(h:Human,_g:GameOver){
        this.respawn_human(h)
    }
    override make_gameover(h:Human,win:boolean,params?:DamageParams):GameOver|undefined{
        const g=super.make_gameover(h,win,params)
        return g&&{...g,type:GameOverType.Restart}
    }
    override on_human_die(h:Human,params:DamageParams){
        super.on_human_die(h,params)
        if(this.settings.respawn_time!==undefined)this.respawn_human(h,this.settings.respawn_time)
    }
    override get_spawn_position(_h:Human):Vec2|undefined{
        return v2.add(v2.dscale(this.scene.map.size,2),v2(random.float(-2,2),random.float(-2,2)))
    }
    override async generate_map():Promise<void>{
        const map=this.scene.make_gelo("gamemap") as SI_GameMap
        this.scene.map=map
        this.scene.gelo.registry(map)
        const def=get_map_def(this.settings.map?.def??"debug")
        map.generate(def,this.settings.map?.seed)

        const a=this.scene.gelo.registry(this.scene.make_gelo("ambient")!) as unknown as SI_Ambient
        a.set_config(def.ambient??{})
    }
}
