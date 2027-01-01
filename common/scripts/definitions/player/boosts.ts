import { Definition } from "../../../engine/core.ts";
import { SideEffect, SideEffectType } from "./effects.ts";
import { DamageReason } from "../utils.ts";

export interface BoostDef extends Definition{
    color:string
    animation_color:string
    particle:string

    shield?:{
        multiplier:number
        penetrate:number
        break_invensibility:number

        hit_animation:string
        break_animation:string
    }
    se?:{
        update_modifiers?:(human:any)=>Record<string,number>
        tick?:(dt:number,human:any)=>number
        on_hitted?:(human:any)=>void
        can_apply?:(e:SideEffect,human:any)=>boolean
    }
}

export function Boosts_Default_Init():BoostDef[]{
    return [
        {
            id_string:"adrenaline",
            color:"#ff0",
            animation_color:"#ff07",
            particle:"boost_adrenaline_particle",
            se:{
                tick(dt,h){
                    const percent=h.boost.value/h.boost.max
                    if(h.boost.value>0){
                        let regen=h.boost.max*0.01
                        if(percent<0.25)regen*=0.5
                        if(percent<0.5)regen*=0.65
                        if(percent<0.8)regen*=0.8
                        h.health.value=Math.min(h.health.value+(regen*dt),h.health.max)
                        h.boost.value=Math.max(h.boost.value-0.23*dt,0)
                    }
                    return percent>=0.5/2?1.1:1
                }
            }
        },
        {
            id_string:"shield",
            color:"#08f",
            animation_color:"#08f7",
            shield:{
                multiplier:1.1,
                penetrate:2.2,
                break_invensibility:0.4,

                break_animation:"shield_break",
                hit_animation:"shield_hit",
            },
            particle:"boost_shield_particle"
        },
        {
            id_string:"mana",
            color:"#92a",
            animation_color:"#92a7",
            particle:"boost_mana_particle"
        },
        {
            id_string:"addiction",
            color:"#e13",
            animation_color:"#e137",
            particle:"boost_addiction_particle",
            se:{
                tick(dt,h){
                    h.boost.value=Math.max(h.boost.value-0.2*dt,0)
                    if(h.boost.time<=0){
                        h.boost.time=3
                        let damage=(h.boost.max/h.boost.value)
                        if(Number.isNaN(damage))damage=100
                        h.piercing_damage({
                            amount:(damage*0.009)*100,
                            position:h.position,
                            critical:false,
                            direction:0,
                            penetration:1,
                            reason:DamageReason.Abstinence,
                        })
                    }else{
                        h.boost.time-=dt
                    }
                    return 1+(h.boost.value/h.boost.max)*0.25
                },
                update_modifiers(h){
                    return {
                        damage:1+(1-(h.boost.value/h.boost.max))*0.5
                    }
                }
            }
        },
        {
            id_string:"green_bless",
            color:"#1f3",
            animation_color:"#1f37",
            particle:"boost_green_bless_particle",
            shield:{
                multiplier:4,
                penetrate:2,
                break_invensibility:0.2,
                break_animation:"shield_break",
                hit_animation:"shield_hit",
            },
            se:{
                tick(dt,h){
                    if(h.boost.time<6)h.boost.time+=dt
                    if(h.boost.time>=6){
                        h.boost.value=Math.min(h.boost.value+50*dt,h.boost.max)
                    }
                    h.health.value=Math.min(h.health.value+(h.boost.max*dt)*0.007,h.health.max)
                    return 1.1
                },
                on_hitted(h){
                    h.boost.time=0
                }
            }
        },
        {
            id_string:"death",
            color:"#001",
            animation_color:"#0017",
            particle:"boost_death_particle",
            se:{
                can_apply(s,h){
                    return s.type!==SideEffectType.Heal||(s.boost?.def==="green_bless"||s.boost?.def==="death")
                },
                tick(dt,h){
                    if(h.boost.time<=0){
                        h.boost.time+=1
                        h.boost.value=Math.min(h.boost.value+((h.boost.max/160)),h.boost.max)
                    }else{
                        h.boost.time-=dt
                    }
                    if(h.boost.value>=h.boost.max){
                        h.die({
                            amount:h.health.value,
                            critical:true,
                            position:h.position,
                            direction:0,
                            penetration:1,
                            reason:DamageReason.SideEffect,
                        })
                    }
                    return 1.25
                },
                update_modifiers(h):Record<string,number>{
                    return {
                        damage_reduction:0.25,
                        speed:1+(h.boost.value/h.boost.max)*0.5,
                        damage:1+(h.boost.value/h.boost.max)*0.25
                    }
                },
            }
        }
    ]
}