import { FloorType, type MapBiomeDef, RiversDef, type TerrainShapeDef } from "common/scripts/others/terrain.ts";
import { LootAditional, MinimapObject, MinimapObjectType, SpawnMode, type Layers } from "common/scripts/others/constants.ts";
import { Collider2D, LootTable, Orientation, Random1, Rect,  Vec2, WeightDefinition } from "common/engine/core.ts";
import { type GameADefinitions } from "common/scripts/definitions/game_defs.ts";
import { type SI_GameMap } from "../instances/gelo/map.ts";
import { WallsDef } from "common/scripts/definitions/objects/walls.ts";

export type MapObjectGeneration={def:string|(WeightDefinition&{def:string})[],count:Random1,layer?:Layers,spawn?:SpawnMode}
export type MapObjectFixedGeneration={
    type:1 // Obstacle
    position:Vec2
    def:string
    layer?:number
    rotation?:number
    scale?:number
    variation?:number
}|{
    type:2 // Building
    position:Vec2
    def:string
    layer?:number
    side?:number
}|({
    type:3 // Wall
    position:Vec2
}&WallsDef)
export interface MapStructureDef extends TerrainShapeDef{
    position?:Vec2
    spawn?:MapObjectGeneration[]
    fixed?:{}
    region?:MinimapObject&{type:MinimapObjectType.Region}
}
export interface IslandDef{
    position?:Vec2
    size?:Vec2
    spawn?:MapObjectGeneration[]
    structures?:MapStructureDef[]
    terrain?:{
        rivers?:{
            defs:RiversDef[]
            expansion?:number
            spawn_floor:number
            divisions:number
        }
    }&TerrainShapeDef,
}
export interface MapObjectItem{
    def:string
    position:Vec2
    layer?:number
    count:number
    velocity?:Vec2
    skin?:number
    aditional?:{count:number,item:string}[]
}
export interface MapObjectBuilding{
    def:string
    position:Vec2
    side?:Orientation
    layer?:number
}
export interface MapDef{
    loot_tables:Record<string,LootTable<LootAditional>>
    default_floor?:FloorType
    size:Vec2
    bounds?:Rect
    bounds_size?:number
    generation:{
        base:FloorType
        base_tint?:number
        spawn?:MapObjectGeneration[]
        islands?:IslandDef[]
        callback?:(map:SI_GameMap)=>void
    }
    assets?:{
        textures?:string[]
    }
    players_spawn?:SpawnMode
    definitions?:GameADefinitions
    seed?:number
    ambient?:AmbientSettings
    biome:MapBiomeDef
    deadzone_initial_size?:number
}

export interface AmbientSettings{
    rain?:{
        enabled:boolean
        thunderstorm_chance?:number
        thunderstorm_stop_chance?:number

        rain_lerp_speed?:number
        rain_cycle?:number
        rain_chance?:number
        rain_stop_chance?:number
    }
    particles?:string[]
}
export interface BRMapDef extends MapDef{
}
export interface CounterMapDef extends MapDef{
    spawn:Collider2D[]
}