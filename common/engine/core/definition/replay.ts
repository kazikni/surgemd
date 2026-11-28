import { DynamicStream, StaticStream, Stream } from "../net/stream.ts"

export const replay_frame_type={
    packets:0,
}
export interface ReplayFrame{
    type:number
    packets:Stream
    duration:number
}
export interface ReplayMeta{
    game_version:string
    ntps:number
    date:number
}

export class Replay{
    static readonly magic=".REPL"
    static readonly version=1

    meta:ReplayMeta
    frames:ReplayFrame[]=[]
    duration:number=0

    constructor(meta:ReplayMeta){
        this.meta=meta
    }

    add_frame(packets:Stream,duration:number,type:number=replay_frame_type.packets){
        const data=packets.data.slice(0,packets.length)
        const stream=new StaticStream(data.buffer)
        stream.length=data.length
        this.frames.push({type,packets:stream,duration})
        this.duration+=duration
    }

    encode():Uint8Array{
        let size=64+this.meta.game_version.length
        for(const f of this.frames)size+=8+f.packets.length
        const stream=new DynamicStream(size)
        for(let i=0;i<Replay.magic.length;i++)stream.write_uint8(Replay.magic.charCodeAt(i))
        stream.write_uint16(Replay.version)

        const meta=new DynamicStream(64)
        meta.write_string(this.meta.game_version,1)
        meta.write_uint8(this.meta.ntps)
        meta.write_float64(this.meta.date)
        meta.write_float64(this.duration)
        stream.write_stream_dynamic(meta)

        stream.write_uint32(this.frames.length)
        for(const f of this.frames){
            stream.write_uint8(f.type)
            stream.write_float32(f.duration)
            stream.write_stream_dynamic(f.packets)
        }
        return stream.data.slice(0,stream.length)
    }

    static decode(buffer:ArrayBuffer):Replay{
        const stream=new StaticStream(buffer)
        stream.length=buffer.byteLength
        let magic=""
        for(let i=0;i<Replay.magic.length;i++)magic+=String.fromCharCode(stream.read_uint8())
        if(magic!==Replay.magic)throw new Error("Invalid Replay File")
        const version=stream.read_uint16()
        if(version>Replay.version)throw new Error(`Unsupported Replay Version ${version}`)

        const meta=stream.read_stream_dynamic()
        const replay=new Replay({
            game_version:meta.read_string(1),
            ntps:meta.read_uint8(),
            date:meta.read_float64(),
        })

        const count=stream.read_uint32()
        for(let i=0;i<count;i++){
            const type=stream.read_uint8()
            const duration=stream.read_float32()
            const packets=stream.read_stream_dynamic()
            replay.frames.push({type,packets,duration})
            replay.duration+=duration
        }
        return replay
    }
}
