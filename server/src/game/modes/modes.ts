import { type GameConfig } from "common/scripts/config/config.ts";
import { type SimulatedScene } from "../main/base.ts";
import { BattleRoyale } from "./battle_royale.ts";
import { DebugMode } from "./debug.ts";
import { ModeManager } from "./mode_manager.ts";
import { level_events, type SI_Level } from "../instances/gelo/mode/level.ts";
import { BaseGEL } from "common/engine/core.ts";

export type ModeFactory=new(settings:any)=>ModeManager<any>

export const GameModes:Record<string,ModeFactory>={
    normal:BattleRoyale,
    battle_royale:BattleRoyale,
    debug:DebugMode,
}
export function get_game_mode(name?:string):ModeFactory{
    return GameModes[name??"normal"]??GameModes.normal
}

export async function setup_game_scene(scene:SimulatedScene,config:GameConfig):Promise<ModeManager<any>>{
    let level:SI_Level|undefined
    if(config.level){
        level=scene.make_gelo("level") as SI_Level
        scene.gelo.registry(level)
        await level.load(scene.app.fs,config.level)
        config=await level.get_config(config)
    }

    const Mode=get_game_mode(config.mode)
    const mode=new Mode(config.settings??{})
    level?.init(mode)
    await mode.init(scene)
    if(level)await BaseGEL.emit_event_await(level,level_events.begin)
    return mode
}