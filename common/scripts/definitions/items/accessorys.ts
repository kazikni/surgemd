import { object_instance_type } from "../../others/constants.ts";
import { Definition, Numeric, tdm } from "../../../engine/core.ts";
import { TD, TDType } from "../../../engine/core/lang/td.ts";
import { ItemRank } from "../../others/item.ts";
import { SideEffectType } from "../player/effects.ts";
import { BulletReflection, GameItemDefTD, type GameItemType, type GameObjectDefinitionType } from "../utils.ts";

export const AccessoryTD:TD={
    type:TDType.object,
    content:[
        ...GameItemDefTD,
        {name:"property",content:{type:TDType.array,content:tdm.string1,len_bytes:1}},
        {name:"modifiers",content:tdm.any},
    ]
}
export interface AccessoryDef extends Definition{
    def_type?:GameObjectDefinitionType.item
    item_type?:GameItemType.accessory
    name?:string
    tname?:string
    rank:ItemRank

    property?:string[]
    modifiers?:Record<string,number>
    events?:Record<string,(e:any)=>void>
}

export function AccessoryDropLootFromObstacle(table:string){
    return (e:any)=>{
        for(const data of e.obstacle.scene.mode.get_loot(e.obstacle.scene.mode.loot_tables.tables.get(table))){
            e.obstacle.scene.add_object(e.obstacle.scene.make_object(object_instance_type.loot),e.obstacle.layer,undefined,{data,position:e.obstacle.collider.random_point()})
        }
    }
}
export function Accessorys_Default_Init():AccessoryDef[]{
    return [
        {
            id_string:"rip_ammo",
            rank:ItemRank.A,
            events:{
                "gun_shoot":(e)=>{
                    if(e.bullet.on_hit_explosion)return
                    e.bullet.damage*=0.6
                    e.bullet.tracer_height*=1

                    const spread=Numeric.clamp(e.spread*0.005,0.01,0.045)

                    let b=e.bullet.clone()
                    b.damage*=0.45
                    b.tracer_alpha*=0.7
                    b.tracer_height*=0.45
                    b.set_direction(e.angle-spread)

                    b=e.bullet.clone()
                    b.damage*=0.45
                    b.tracer_alpha*=0.7
                    b.tracer_height*=0.45
                    b.set_direction(e.angle+spread)
                }
            },
        },
        {
            id_string:"high_quality_projectiles",
            rank:ItemRank.A,
            events:{
                "gun_shoot":(e)=>{
                    e.bullet.damage*=1.05
                    e.bullet.set_satured(0)
                }
            }
        },
        {
            id_string:"first_last_great",
            rank:ItemRank.A,
            events:{
                "gun_shoot":(e)=>{
                    if(e.item.ammo===0||e.item.ammo===e.item.get_capacity()-1){
                        e.bullet.damage*=1.2
                        e.bullet.speed*=1.2
                        e.bullet.tracer_height*=1.75
                        e.bullet.set_satured(0)
                    }
                }
            }
        },
        {
            id_string:"good_reflective_bullet",
            rank:ItemRank.A,
            events:{
                "bullet_reflect":(e)=>{
                    e.bullet.damage*=2
                    e.bullet.tracer_alpha*=2
                    if(e.bullet.reflection_count>1)return
                    e.bullet.damage*=1.25
                    e.bullet.speed*=1.2
                    e.bullet.tracer_height*=1.75
                    e.bullet.set_satured(0)
                }
            }
        },
        {
            id_string:"hp_bullets",
            rank:ItemRank.Developer,
            events:{
                "gun_shoot":(e)=>{
                    e.bullet.penetration*=0.3
                    e.bullet.set_satured(1)
                }
            }
        },
        {
            id_string:"ghost_bullets",
            rank:ItemRank.A,
            events:{
                "gun_shoot":(e)=>{
                    e.bullet.pass_through_everthing=true
                    e.bullet.speed*=0.7
                    e.bullet.damage*=0.7
                    e.bullet.tracer_alpha*=0.5
                }
            }
        },
        {
            id_string:"incendiary_bullets",
            rank:ItemRank.A,
            events:{
                "gun_shoot":(e)=>{
                    e.bullet.damage*=0.95
                    e.bullet.speed*=0.95
                    if(!e.bullet.effects)e.bullet.effects=[]
                    e.bullet.effects.push({
                        type:SideEffectType.AddEffect,
                        duration:10,
                        effect:"fire"
                    })
                }
            }
        },

        {
            id_string:"liquid_insanity",
            rank:ItemRank.A,
            events:{
                "kill":(e)=>{
                    if(e.victim===e.killer)return
                    e.owner.give_boost(25)
                    e.owner.health.value+=25
                    e.owner.apply_side_effect({
                        type:SideEffectType.AddEffect,
                        duration:4,
                        effect:"kill_haste"
                    })
                }
            }
        },
        {
            id_string:"pygmy_necklace",
            rank:ItemRank.A,
            modifiers:{
                size:0.75,
                speed:1.1
            },
        },
        {
            id_string:"lucky_coin",
            rank:ItemRank.A,
            events:{
                "obstacle_destroy":AccessoryDropLootFromObstacle("normal_loot")
            }
        },
        {
            id_string:"nature_leaf",
            rank:ItemRank.A,
            events:{
                "damage":(e)=>{
                    e.player.apply_side_effect({
                        type:SideEffectType.AddEffect,
                        duration:2,
                        effect:"nature_help"
                    })
                }
            }
        },

        {
            id_string:"sprite_ammo",
            rank:ItemRank.A,
            property:["infinity_ammo"],
            events:{
                "pickup":(e)=>{
                    e.user.inventory.infinity_ammo=e.user.inventory.has_property("infinity_ammo")
                },
                "drop":(e)=>{
                    e.user.inventory.infinity_ammo=e.user.inventory.has_property("infinity_ammo")
                }
            }
        },
        {
            id_string:"biggest_magazine",
            rank:ItemRank.A,
            property:["extended_capacity"],
            events:{
                "pickup":(e)=>{
                    e.user.inventory.extended_capacity=e.user.inventory.has_property("extended_capacity")
                },
                "drop":(e)=>{
                    e.user.inventory.extended_capacity=e.user.inventory.has_property("extended_capacity")
                }
            }
        },
        {
            id_string:"self_revive",
            rank:ItemRank.A,
            property:["self_revive"],
            events:{
                "pickup":(e)=>{
                    e.user.self_revive=e.user.inventory.has_property("self_revive")
                },
                "drop":(e)=>{
                    e.user.self_revive=e.user.inventory.has_property("self_revive")
                }
            }
        },
        {
            id_string:"all_reflect",
            rank:ItemRank.Developer,
            events:{
                "gun_shoot":(e)=>{
                    e.bullet.reflection=BulletReflection.All
                }
            }
        },
    ]
}