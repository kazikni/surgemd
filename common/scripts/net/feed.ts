import { type Stream } from "../../engine/core.ts";
import { type DamageReason } from "../definitions/utils.ts";

export enum FeedMessageType{
    Kill,
    Knock,
}
export interface FeedMessage{
    type:FeedMessageType
    reason:DamageReason
    victim:number
    killer?:number
    kills?:number
    source?:number
}

export function encode_feed_message(stream:Stream,m:FeedMessage){
    stream.write_boolean_group(m.killer!==undefined,m.kills!==undefined,m.source!==undefined)
    .write_uint8(m.type)
    .write_uint8(m.reason)
    .write_id(m.victim)
    if(m.killer!==undefined)stream.write_id(m.killer)
    if(m.kills!==undefined)stream.write_uint16(m.kills)
    if(m.source!==undefined)stream.write_uint16(m.source)
}
export function decode_feed_message(stream:Stream):FeedMessage{
    const [has_killer,has_kills,has_source]=stream.read_boolean_group()
    return {
        type:stream.read_uint8() as FeedMessageType,
        reason:stream.read_uint8() as DamageReason,
        victim:stream.read_id(),
        killer:has_killer?stream.read_id():undefined,
        kills:has_kills?stream.read_uint16():undefined,
        source:has_source?stream.read_uint16():undefined,
    }
}
