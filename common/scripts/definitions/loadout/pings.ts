import { Definition, type Vec2 } from "../../../engine/core.ts";
import { GameObjectDefinitionType } from "../utils.ts";
export interface PingDef extends Definition{
    def_type?:GameObjectDefinitionType.ping
    lifetime?:number

    pulse?:{
        infinity?:boolean
        interval?:number
        duration?:number
        scale?:number
    }

    allow_player?:boolean
    world_version?:boolean
}
export interface MapZone{
    id:number
    position:Vec2
    radius:number
    color:number
    icon?:string
}
export function Pings_Default_Init():PingDef[]{
    return [
        {
            id_string:"airdrop",
            lifetime:13
        },

        {id_string:"alert",world_version:true,allow_player:true},
        {id_string:"here",world_version:true,allow_player:true},
        {id_string:"heal",world_version:true,allow_player:true},
        {id_string:"gift",world_version:true,allow_player:true},
    ]
}
