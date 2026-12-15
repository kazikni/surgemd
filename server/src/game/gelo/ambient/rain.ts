import { gel_events, GELComponent, Numeric, random, Stream } from "common/engine/core.ts";
import { gelo_instance_type } from "common/scripts/others/constants.ts";
import { GELONet, SimulatedGELO } from "../../main/base.ts";
import { type SI_Ambient } from "./ambient.ts";

export interface RainConfig{
    thunderstorm_chance:number
    thunderstorm_stop_chance:number

    rain_lerp_speed:number
    rain_cycle:number
    rain_chance:number
    rain_stop_chance:number
}
export const DefaultRain:RainConfig={
    thunderstorm_chance:0.25,
    thunderstorm_stop_chance:0.1,

    rain_cycle:1,
    rain_lerp_speed:1,
    rain_stop_chance:0.2,
    rain_chance:0.01,
}
export const DefaultSnowRain:RainConfig={
    ...DefaultRain,
    thunderstorm_chance:0,
}

export type SI_Rain=SimulatedGELO&{
    rain:number
    thunder_storm:number
    target_rain:number
    rain_timer:number
    rain_state:number

    ambient:SI_Ambient
    config:RainConfig

    set_rain(rain:number):void
}
export const si_rain:GELComponent<SI_Rain>={
    id_string:"si_rain",
    events:{
        [gel_events.bind](){
            this.instance_type=gelo_instance_type.rain
            this.net_type=GELONet.General
            this.rain=0
            this.thunder_storm=0
            this.target_rain=0
            this.rain_timer=0
            this.rain_state=0
            this.config=DefaultRain
        },
        [gel_events.tick](dt:number){
            if(!this.scene.mode.started)return
            const rules=this.config

            this.rain_timer-=dt*rules.rain_cycle
            if(this.rain_timer<=0){
                if(this.rain===0&&this.target_rain===0){
                    if(Math.random()<=rules.rain_chance){
                        this.target_rain=random.float(0.1,1)
                        this.rain_state=1
                        this.thunder_storm=0
                        if(Math.random()<=rules.thunderstorm_chance)this.thunder_storm=random.float(0.1,1)
                    }
                    this.rain_timer+=10
                }else if(this.rain_state===2){
                    if(Math.random()<=rules.rain_stop_chance){
                        this.target_rain=0
                    }else{
                        this.target_rain=random.float(0.1,1)
                    }
                    this.rain_state=1
                    this.rain_timer=random.float(5,15)
                    if(this.thunder_storm===0){
                        if(Math.random()<=rules.thunderstorm_chance)this.thunder_storm=random.float(0.1,1)
                    }else{
                        if(Math.random()<=rules.thunderstorm_stop_chance)this.thunder_storm=0
                    }
                }
            }

            const dist=Math.abs(this.target_rain-this.rain)
            if(dist>0.01){
                this.rain=Numeric.lerp(this.rain,this.target_rain,Numeric.dt_expo_inter(rules.rain_lerp_speed*0.1,dt*rules.rain_cycle))
                this.net_dirty=true
            }else{
                this.rain=this.target_rain
                if(this.rain_state===1&&this.target_rain!==0){
                    this.rain_state=2
                    this.rain_timer=random.float(20,60)
                }
            }
        },
        [gel_events.net_encode](stream:Stream){
            stream.write_float(this.rain,0,1,2)
            stream.write_float(this.thunder_storm,0,1,2)
        },
        [gel_events.checkpoint_encode](stream:Stream){
            stream.write_float32(this.rain)
            stream.write_float32(this.target_rain)
            stream.write_float32(this.thunder_storm)
            stream.write_uint8(this.rain_state)
            stream.write_float32(this.rain_timer)
        },
        [gel_events.checkpoint_decode](stream:Stream){
            this.rain=stream.read_float32()
            this.target_rain=stream.read_float32()
            this.thunder_storm=stream.read_float32()
            this.rain_state=stream.read_uint8()
            this.rain_timer=stream.read_float32()
        },
    },
    methods:{
        set_rain(rain:number){
            this.target_rain=rain
            this.rain_state=1
            this.rain_timer=random.float(10,30)
        },
    },
}
export const si_snow_rain:GELComponent<SI_Rain>={
    id_string:"si_snow_rain",
    events:{
        [gel_events.bind](){
            this.instance_type=gelo_instance_type.snow_rain
            this.config=DefaultSnowRain
        },
    },
    extensions:[si_rain],
}
