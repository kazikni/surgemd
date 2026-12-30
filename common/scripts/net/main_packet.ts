import { Packet, type Stream } from "../../engine/core.ts";
import { type GameADefinitions, type GameDefinition } from "../definitions/game_defs.ts";
import { LoadoutPreset } from "../definitions/utils.ts";
import { GameConstants } from "../others/constants.ts";
export interface LoadingRequest{
    language_paths:string[]
    textures:string[]
    definitions:GameADefinitions
    assets_map:Record<string,string>
    assets_list:string[]
}
export function create_loading_request():LoadingRequest{
    return {
        language_paths:[],
        textures:[],
        definitions:{},
        assets_map:{},
        assets_list:[]
    }
}
export function encode_loading_request(request:LoadingRequest,definitions:GameDefinition,stream:Stream){
    stream.write_array(request.language_paths,(v)=>stream.write_string(v,1),1)
    stream.write_array(request.textures,(v)=>stream.write_string(v,1),1)
    stream.write_string_dict(request.assets_map,(v)=>stream.write_string(v,1),2,1)
    stream.write_array(request.assets_list,(v)=>stream.write_string(v,1),2)
    definitions.encode_gameadefinitons(request.definitions,stream)
}
export function decode_loading_request(definitions:GameDefinition,stream:Stream):LoadingRequest{
    return {
        language_paths:stream.read_array(()=>stream.read_string(1),1),
        textures:stream.read_array(()=>stream.read_string(1),1),
        assets_map:stream.read_string_dict(()=>stream.read_string(1),2,1),
        assets_list:stream.read_array(()=>stream.read_string(1),2),
        definitions:definitions.decode_gameadefinitions(stream)
    }
}
export interface JoinData{
    name:string
    group_token?:string
    loadout?:LoadoutPreset
}

export class JoinPacket extends Packet{
    ID=1
    Name="join"

    data:JoinData={name:""}

    constructor(data?:JoinData){
        super()
        if(data)this.data=data
    }
    encode(stream: Stream): void {
        stream.write_string_sized(this.data.name,GameConstants.player.max_name_size)
        stream.write_string_sized(this.data.group_token??"",20)
        stream.write_boolean_group(this.data.loadout!==undefined)
        if(this.data.loadout)stream.write_any(this.data.loadout,1,1)
    }
    decode(stream: Stream): void {
        this.data={
            name:stream.read_string_sized(GameConstants.player.max_name_size),
            group_token:stream.read_string_sized(20),
        }
        const [has_loadout]=stream.read_boolean_group()
        if(has_loadout)this.data.loadout=stream.read_any(1,1) as LoadoutPreset
    }
}
