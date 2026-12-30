import { Definition, FrameDef, FrameTransform, Collider2D, Random1, Vec2, WeightDefinition } from "../../../engine/core.ts";
import { SMRF } from "../../../engine/core/lang/context_command.ts";
import { SpawnMode } from "../../others/constants.ts";
import { FloorType } from "../../others/terrain.ts";
import { HitParticlesDef, HitSoundsDef, ScopeChange } from "../utils.ts";
import { DecalTint } from "./decals.ts";
import { WallsDef } from "./walls.ts";
//20mm = 0.17619
//2mm  = 0.017619
export type BuildingCeilingDef={
    frame:FrameDef
    variations?:number[]
    collider:Collider2D
    below?:{
        deenabled?:boolean
        duration?:number
        alpha?:number
    }
    layer?:number
    connections?:number[]
    scope_change?:ScopeChange
    destroy?:{
        frame:FrameDef
        sound?:string
        count:number
        particles?:FrameDef&{
            count:number
            speed?:Random1
            scale_variation?:Random1
        }
    }
}
export type PuzzlePiece={
    id?:string
    value?:string
}
export enum BuildingObjectType{
    obstacle,
    subbuilding,
    decal,
    loot
}

export type BuildingObjectDecal={
    def:string
    position:Vec2
    rotation?:number
    scale?:number
    layer?:number
    tint?:DecalTint
}
export type BuildingObjectLoot={
    table:string
    position:Vec2
}
export type BuildingObjectSubBuilding={
    def:string|((WeightDefinition&{def:string})[])
    position:Vec2
    layer?:number
    rotation?:0|1|2|3
}
export type BuildingObjectObstacle={
    def:string|((WeightDefinition&{def?:string})[])
    id?:number
    position:Vec2
    connections?:number[]
    skin?:number
    variation?:number
    layer?:number
    rotation?:number
    scale?:number
    stairs_dest?:Record<number,number>
    allow_biome_skin?:boolean
    press_data?:{
        activated?:boolean
        locked?:boolean
        allow_switch?:boolean
    }
    door_data?:{
        locked?:boolean
        cant_close?:boolean
        only_side?:-1|1
        open_state?:-1|0|1
    }
    puzzle_piece?:PuzzlePiece
}
export type BuildingObject=({
    type:BuildingObjectType.obstacle
}&BuildingObjectObstacle)|({
    type:BuildingObjectType.subbuilding
}&BuildingObjectSubBuilding)|({
    type:BuildingObjectType.decal
}&BuildingObjectDecal)|({
    type:BuildingObjectType.loot
}&BuildingObjectDecal)

export type PuzzleCondition=({
    type:"code"
    value?:string
    dont_need_orden?:boolean
}|{
    type:"break"
    id?:number|number[]
}|{
    type:"press"
    id?:number|number[]
})&{
    negate?:boolean
}
export type PuzzleAction={
    type:"door"
    id:number|number[]
    locked?:boolean
    cant_close?:boolean
    only_side?:-1|1
    open_state?:-1|0|1
}|{
    type:"press"
    id:number|number[]
    locked?:boolean
    can_switch?:boolean
    activated?:boolean
}|{
    type:"wait"
    time:number
}|{
    type:"puzzle"
    id?:string // undefined = self
    lock?:boolean
    solved?:boolean
}|{
    type:"check_fail"
}
export interface BuildingPuzzleDef{
    id_string?:string // Default = "main"
    global?:boolean
    code?:{
        value?:string
        size:number
    }

    complete_actions?:PuzzleAction[]
    complete_conditions?:PuzzleCondition[]

    fail_actions?:PuzzleAction[]
    fail_conditions?:PuzzleCondition[]

    check_actions?:PuzzleAction[]
}
export interface BuildingDef extends Definition{
    no_collisions?: boolean
    no_projectiles_collision?: boolean
    reflect_bullets?:boolean
    no_spawn_collision?:boolean
    is_ghost?:boolean

    ceiling?:BuildingCeilingDef[]
    floor_image?:(FrameDef&{create_shadow?:boolean})[]
    floor_smrf?:(FrameTransform&{content:SMRF})[]

    generate:{
        obstacles?:BuildingObjectObstacle[]
        walls?:WallsDef[]
        decals?:BuildingObjectDecal[]
        sub_building?:BuildingObjectSubBuilding[]
        loots?:BuildingObjectLoot[]
        floors?:{collider:Collider2D,type:FloorType,visible?:boolean,layer?:number}[]
        stair_data?:{
            collider:Collider2D
            dest:number
        }[]
        puzzles?:BuildingPuzzleDef[]
    }
    spawnCollider?:Collider2D
    collider?:Collider2D
    spawnMode?:SpawnMode
    assets?:{
        sounds?:HitSoundsDef
        particles?:HitParticlesDef
    }
}
export const BuildingDefBlocked:Set<string>=new Set(["generate","spawnMode","spawnCollider"])