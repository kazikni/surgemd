import { BaseGELO, CheckpointSettings, gel_events, Scene2D, Stream } from "common/engine/core.ts";
import { type SimApplication, GELONet, SimObject, type SimulatedScene } from "./base.ts";
import { type SI_GameMap } from "../instances/gelo/map.ts";
import { type ModeManager } from "../modes/mode_manager.ts";
import { PlayersManager } from "../players/players.ts";
import { Loot } from "../instances/objects/loot.ts";
import { Human } from "../instances/objects/human/human.ts";
import { Bullet } from "../instances/objects/projectile/bullet.ts";
import { Explosion } from "../instances/objects/projectile/explosion.ts";
import { Grenade } from "../instances/objects/projectile/grenade.ts";
import { Decal } from "../instances/objects/decal.ts";
import { SyncedParticle } from "../instances/objects/synced_particle.ts";
import { create_loading_request, type LoadingRequest } from "common/scripts/net/main_packet.ts";
import { object_instance_type } from "common/scripts/others/constants.ts";
import { DamageSplash } from "../instances/objects/damage_splash.ts";
import { Plane } from "../instances/objects/global/plane.ts";
import { Parachute } from "../instances/objects/parachute.ts";
import { Obstacle } from "../instances/objects/static_body/obstacle.ts";
import { Walls } from "../instances/objects/static_body/walls.ts";
import { Building } from "../instances/objects/static_body/building.ts";

export type ServerObject=SimObject
export class ServerGELO extends BaseGELO{
    declare app:SimApplication
    declare scene:SimulationScene
    override net_type:GELONet=GELONet.None
    override net_dirty:boolean=true
}

export interface SimulationDefs{
    objects:Record<number|string,(...args:any[])=>ServerObject>
    gelo:Record<number|string,(...args:any[])=>ServerGELO>
}

export const simulation_defs:SimulationDefs={
    objects:{
        [object_instance_type.human]:()=>new Human(),
        [object_instance_type.loot]:()=>new Loot(),
        [object_instance_type.obstacle]:()=>new Obstacle(),
        [object_instance_type.bullet]:()=>new Bullet(),
        [object_instance_type.explosion]:()=>new Explosion(),
        [object_instance_type.grenade]:()=>new Grenade(),
        [object_instance_type.decal]:()=>new Decal(),
        [object_instance_type.synced_particle]:()=>new SyncedParticle(),
        [object_instance_type.damage_splash]:()=>new DamageSplash(),
        [object_instance_type.plane]:()=>new Plane(),
        [object_instance_type.parachute]:()=>new Parachute(),
        [object_instance_type.wall]:()=>new Walls(),
        [object_instance_type.building]:()=>new Building(),
    },
    gelo:{},
}

export class SimulationScene extends Scene2D<ServerObject,ServerGELO> implements SimulatedScene{
    declare app:SimApplication
    map!:SI_GameMap&ServerGELO
    mode!:ModeManager<any,any>
    players:PlayersManager<any>=new PlayersManager()

    defs:SimulationDefs

    global_objects: Record<number, SimObject>={}
    damage_splashes: Record<number, DamageSplash[]>={}

    loading_request:LoadingRequest=create_loading_request()

    constructor(defs:SimulationDefs=simulation_defs){
        super()
        this.defs=defs
        this.gelo.make_gelo_net_cb=(tp)=>this.make_gelo(tp)
    }

    override make_object(type:number|string,...args:any[]):ServerObject|undefined{
        return this.defs.objects[type]?.(...args)
    }
    override make_gelo(type:number|string,...args:any[]):ServerGELO|undefined{
        const instances=this.app.definitions.instances
        const def=typeof type==="string"?instances.getFromStringSafe(type):instances.getFromNumberSafe(type)
        if(def){
            const gelo=new ServerGELO()
            gelo.instance_type=def.id_number!
            for(const c of def.server?.components??[]){
                const component=typeof c==="string"?this.app.definitions.components.getFromStringSafe(c):c
                if(!component){
                    console.warn(`Component "${c}" not found for instance "${def.id_string}"`)
                    continue
                }
                gelo.add_component(component.factory?component.factory():component)
            }
            return gelo
        }
        return this.defs.gelo[type]?.(...args)
    }

    override update(dt:number):void{
        super.update(dt,false,false)
        this.mode?.tick(dt)
    }
    override net_update(){
        super.net_update()
        this.gelo.call_all(gel_events.net_update)
    }

    override make_checkpoint(stream:Stream,settings:CheckpointSettings={}){
        this.objects.encode_checkpoint(stream,{save_id:true,...settings})
        this.mode.encode_checkpoint(stream)
    }
    override load_checkpoint(stream:Stream){
        this.objects.proccess_checkpoint(stream)
        this.mode.decode_checkpoint(stream)
    }
}