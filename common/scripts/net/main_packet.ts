import { Packet, Stream } from "../../engine/core.ts";
import { LoadoutPreset } from "../definitions/utils.ts";
import { GameConstants } from "../others/constants.ts";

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

export class JoinedPacket extends Packet{
    ID=2
    Name="joined"

    id:number=0
    ntps:number=32

    encode(stream: Stream): void {
        stream.write_id(this.id)
        stream.write_uint8(this.ntps)
    }
    decode(stream: Stream): void {
        this.id=stream.read_id()
        this.ntps=stream.read_uint8()
    }
}
export class SelfUpdatePacket extends Packet{
    ID=3
    Name="self"

    active:number=0
    override encode(stream: Stream): void {
        stream.write_id(this.active)
    }
    override decode(stream: Stream): void {
        this.active=stream.read_id()
    }
}
export class StatePacket extends Packet{
    ID=4
    Name="state"
    override encode(stream: Stream): void {}
    override decode(stream: Stream): void {}
}