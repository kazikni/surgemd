import { gel_events, GELComponent, Stream, v2, Vec2 } from "common/engine/core.ts";
import { gelo_instance_type } from "common/scripts/others/constants.ts";
import { AmbientManager, GELONet, type SimulatedGELO } from "../../main/base.ts";
import { DefaultRain, si_rain, SI_Rain } from "./rain.ts";
import { type AmbientSettings } from "../../maps/base.ts";
import { ServerGELO } from "../../main/scene.ts";

export interface SI_Ambient extends SimulatedGELO,AmbientManager{
    rain?:SI_Rain
    settings:AmbientSettings
    set_config(config:AmbientSettings):void

    get_wind(position:Vec2):Vec2
    get_river_force():number
    get_acceleration(position:Vec2):number
    get_traction(position:Vec2):number
}
export const si_ambient:GELComponent<SI_Ambient>={
    id_string:"si_ambient",
    events:{
        [gel_events.bind](){
            this.instance_type=gelo_instance_type.ambient
            this.net_type=GELONet.None
            if(this.scene)this.scene.ambient=this
        },
        [gel_events.tick](dt:number){
        },
        [gel_events.net_encode](stream:Stream){
            //stream.write_array(this.settings.particles,(v)=>stream.write_string(v,1))
        },
        [gel_events.checkpoint_encode](stream:Stream){
        },
        [gel_events.checkpoint_decode](stream:Stream){
        },
        [gel_events.registry](){
            this.scene.ambient=this
        },
        [gel_events.unregistry](){
            this.scene.ambient=undefined
        }
    },
    methods:{
        set_config(config:AmbientSettings):void{
            this.settings=config
            if(config.rain?.enabled){
                if(!this.rain){
                    this.rain=new ServerGELO() as unknown as SI_Rain
                    this.rain.ambient=this
                    this.rain.add_component(si_rain)
                    this.rain=this.scene.gelo.registry(this.rain) as SI_Rain
                    this.rain.config={...DefaultRain,...config.rain}
                }
            }
        },
        get_wind(position:Vec2):Vec2{
            return v2.zero()
        },
        get_acceleration(position:Vec2):number{
            return 1-(0.4*(this.rain?.rain??0))
        },
        get_traction(position:Vec2):number{
            return 1-(0.2*(this.rain?.rain??0))
        },
        get_river_force():number{
            return 1+(5*(this.rain?.rain??0))
        }
    },
}