import { Matrix, matrix4 } from "../../core/math/matrix.ts"
import { Material, RenderBuffer, Renderer } from "./renderer.ts"

export class VertexBuffer {
    u8: Uint8Array
    f32: Float32Array
    u32: Uint32Array
    view: DataView
    length: number = 0

    constructor(initial_bytes: number = 4096) {
        initial_bytes = Math.max(16, (initial_bytes + 3) & ~3)
        const b = new ArrayBuffer(initial_bytes)
        this.u8 = new Uint8Array(b)
        this.f32 = new Float32Array(b)
        this.u32 = new Uint32Array(b)
        this.view = new DataView(b)
    }

    get data(): Uint8Array {
        return this.u8
    }

    ensure(bytes: number): void {
        const required = this.length + bytes
        if (required <= this.u8.length) return
        let size = this.u8.length
        while (size < required) size *= 2
        const b = new ArrayBuffer(size)
        const u8 = new Uint8Array(b)
        u8.set(this.u8.subarray(0, this.length))
        this.u8 = u8
        this.f32 = new Float32Array(b)
        this.u32 = new Uint32Array(b)
        this.view = new DataView(b)
    }

    reserve(words: number): number {
        const bytes = words << 2
        if (this.length + bytes > this.u8.length) this.ensure(bytes)
        const o = this.length >> 2
        this.length += bytes
        return o
    }

    get aligned(): boolean {
        return (this.length & 3) === 0
    }

    write_float32(v: number): this {
        this.ensure(4)
        this.f32[this.length/4]=v
        this.length += 4
        return this
    }
    write_uint32(v: number): this {
        this.ensure(4)
        this.u32[this.length/4]=v
        this.length += 4
        return this
    }
    write_uint16(v: number): this {
        this.ensure(2)
        this.view.setUint16(this.length, v, true)
        this.length += 2
        return this
    }
    write_uint8(v: number): this {
        this.ensure(1)
        this.u8[this.length++] = v
        return this
    }
    write_uv(x: number, y: number): this {
        this.ensure(4)
        this.u32[this.length/4]=(((x * 65535 + 0.5) | 0) & 65535) | ((((y * 65535 + 0.5) | 0) & 65535) << 16)
        this.length += 4
        return this
    }
    write_color(r: number, g: number, b: number, a: number): this {
        this.ensure(4)
        this.u32[this.length/4]=(r & 255) | ((g & 255) << 8) | ((b & 255) << 16) | ((a & 255) << 24)
        this.length += 4
        return this
    }

    clear(): void {
        this.length = 0
    }
    lock(): this {
        if (this.length === this.u8.length) return this
        const size = Math.max(16, (this.length + 3) & ~3)
        const b = new ArrayBuffer(size)
        const u8 = new Uint8Array(b)
        u8.set(this.u8.subarray(0, this.length))
        this.u8 = u8
        this.f32 = new Float32Array(b)
        this.u32 = new Uint32Array(b)
        this.view = new DataView(b)
        return this
    }
    release(): void {
        this.length = 0
        if (this.u8.length > 16) {
            const b = new ArrayBuffer(16)
            this.u8 = new Uint8Array(b)
            this.f32 = new Float32Array(b)
            this.u32 = new Uint32Array(b)
            this.view = new DataView(b)
        }
    }
    clone(): VertexBuffer {
        const v = new VertexBuffer(this.u8.length)
        v.u8.set(this.u8.subarray(0, this.length))
        v.length = this.length
        return v
    }

    pack_uv(x: number, y: number): number {
        return (((x * 65535 + 0.5) | 0) & 65535) | ((((y * 65535 + 0.5) | 0) & 65535) << 16)
    }
    pack_color(r: number, g: number, b: number, a: number): number {
        return (r & 255) | ((g & 255) << 8) | ((b & 255) << 16) | ((a & 255) << 24)
    }
}
export type BatcherMaterialCommand={
    type:0
    material:Material
    stream:VertexBuffer
    vertex_count:number
    buffer?:RenderBuffer
    params: Record<string, any>
}
export type BatcherSubbatcherCommand={
    type:1
    matrix?:Matrix
    batcher:Batcher
}
export type BatcherCommand=BatcherMaterialCommand|BatcherSubbatcherCommand
export class Batcher {
    commands: BatcherCommand[] = []
    current?: BatcherCommand
    locked:boolean=false
    uploaded:boolean=false
    root:boolean=false

    buffers:Record<number,{stream:VertexBuffer,buffer:RenderBuffer}>={}

    constructor(){
    }
    ensure(material: Material):BatcherMaterialCommand{
        const cur=this.current
        if(cur!==undefined&&cur.type===0&&cur.material===material){
            this.locked=false
            this.uploaded=false
            return cur
        }
        const id=this.commands.length
        let b=this.buffers[id]
        if(!b){
            b=this.buffers[id]={
                stream:new VertexBuffer(),
                buffer:material.renderer.create_buffer()
            }
        }
        b.stream.clear()
        const cmd:BatcherMaterialCommand={
            type:0,
            material,
            params: {},
            stream: b.stream,
            buffer: b.buffer,
            vertex_count:0
        }
        this.current=cmd
        this.commands.push(cmd)
        this.locked=false
        this.uploaded=false
        return cmd
    }
    draw_batcher(batcher:Batcher,matrix?:Matrix){
        this.current={
            type:1,
            batcher,
            matrix
        }
        this.commands.push(this.current)
        this.locked=false
        this.uploaded=false
    }
    render(renderer:Renderer,matrix?: Matrix) {
        if(!matrix)matrix=matrix4.default.identity
        if(!this.uploaded)this.upload()
        for(const cmd of this.commands){
            let m=matrix
            if(cmd.type===0){
                const params={data:cmd.stream.u8.subarray(0,cmd.stream.length),data_count:cmd.vertex_count,buffer:cmd.buffer,...cmd.params}
                if(!cmd.material.initialized){
                    cmd.material.initialized=true
                    cmd.material.initialize?.(cmd.material)
                }
                cmd.material.draw(cmd.material,m,params)
                renderer.draw_calls++
            }else{
                if(cmd.matrix)m=matrix4.mul(m,cmd.matrix)
                cmd.batcher.render(renderer,m)
            }
        }
    }
    clone(){
        const batcher=new Batcher()
        batcher.commands.push(...this.commands)
        if(this.current){
            if(this.current.type===0){
                batcher.current={
                    type:0,
                    material:this.current.material,
                    params:this.current.params,
                    stream:this.current.stream.clone(),
                    vertex_count:this.current.vertex_count
                }
            }else{
                batcher.current={...this.current}
            }
        }
        return batcher
    }

    upload(){
        for(const c of this.commands){
            if(c.type===0){
                if(c.buffer)c.buffer.upload_u8(c.stream.u8.subarray(0,c.stream.length))
            }
        }
        this.uploaded=true
    }
    lock(){
        for(const c of this.commands){
            if(c.type===0){
                if(c.buffer){
                    c.buffer.upload_u8(c.stream.u8.subarray(0,c.stream.length))
                    c.stream.release()
                }else{
                    c.stream.lock()
                }
            }else if(c.type===1){
                c.batcher.lock()
            }
        }
        this.locked=true
        this.uploaded=true
    }
    clear() {
        this.commands.length = 0
        this.current = undefined
        for(const c in this.buffers){
            this.buffers[c].stream.clear()
        }
        this.uploaded=false
        this.locked=false
    }
    free(){
        this.current=undefined
        this.commands.length=0
        for(const c in this.buffers){
            this.buffers[c].buffer.free()
        }
        this.uploaded=false
        this.locked=false
    }
}