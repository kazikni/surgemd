import { Definition, Definitions, FrameDef, Collider2D, KeyFrameSpriteDef } from "../../../engine/core.ts";

export interface DecalTint{
    color:number
    alpha:number
}
export interface DecalDef extends Definition{
    collider?:Collider2D
    assets?:{
        main?:FrameDef
        frames?:KeyFrameSpriteDef[]
    }
    lifetime?:number
}
export interface DecalInstanceDef{
    def:string
    lifetime?:number
    tint?:DecalTint
    scale?:number
}
export function Decals_Default_Init():DecalDef[]{
    return [
        {
            id_string:"explosion_decal",
        },
        {
            id_string:"wood_pallet",
        },
        {
            id_string:"liquid_decal_1",
        },
        {
            id_string:"liquid_decal_2",
        },
        {
            id_string:"liquid_decal_3",
            assets:{
                main:{image:"blood_splash_1"}
            }
        },
        {
            id_string:"liquid_decal_4",
            assets:{
                main:{image:"blood_splash_2"}
            }
        },
        {
            id_string:"liquid_decal_5",
            assets:{
                main:{image:"blood_splash_3"}
            }
        }
    ]
}