import { BaseSceneObject2D, type AbstractApplication, type FileManager, Scene2D, SceneGELO, Vec2 } from "common/engine/core.ts";
import { type GameDefinition } from "common/scripts/definitions/game_defs.ts";
import { type SI_GameMap } from "../instances/gelo/map.ts";
import { ModeManager } from "../modes/mode_manager.ts";
import { type DamageSplash } from "../instances/objects/damage_splash.ts";
import { type PlayersManager } from "../players/players.ts";
import { LoadingRequest } from "common/scripts/net/main_packet.ts";

export interface AmbientManager{
    get_river_force():number
    /*get_wind?(position:Vec2):Vec2
    get_acceleration?(position:Vec2):number
    get_traction?(position:Vec2):number
    get_speed?(position:Vec2):number*/
}
export type SimApplication={
    definitions:GameDefinition
    fs:FileManager
    globals:Record<string,any>
}&AbstractApplication

export type SimulatedScene={
    app:SimApplication
    map:SI_GameMap
    mode:ModeManager<any,any>
    players:PlayersManager<any>
    ambient?:AmbientManager
    damage_splashes:Record<number,DamageSplash[]>
    global_objects:Record<number,SimObject>

    loading_request:LoadingRequest
}&Scene2D<any,any>
export type SimulatedObject=BaseSceneObject2D&{
    scene:SimulatedScene
    app:SimApplication
}
export enum GELONet{
    None,
    General,
    Start,
    Local,
}
export type SimulatedGELO=SceneGELO&{
    app:SimApplication
    scene:SimulatedScene
    net_type:GELONet
    net_dirty:boolean
}

export class SimObject extends BaseSceneObject2D{
    declare app:SimApplication
    declare scene:SimulatedScene
}
