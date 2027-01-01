import { random } from "../math/random.ts";
import { DynamicStream, Stream } from "../net/stream.ts";

export type GELEvent<Object>=(this:Object,...ev:any)=>any
export type GELMethod<Object>=((this:Object,...ev:any)=>any)&{_super?:GELMethod<any>}

export type GELComponent<Object>={
    id_string?:string
    id_number?:number
    string_names?:string[]

    events?:Record<number|string,((GELEvent<Object>)[])|GELEvent<Object>>
    methods?:Record<string,GELMethod<Object>>

    extensions?:GELComponent<any>[]
}
export class DynamicGELComponent<TObject> implements GELComponent<TObject>{
    events?: Record<string | number, GELEvent<any>[]>;
    methods?: Record<string, GELMethod<any>>;
    __owner?: TObject;

    make_event(event: string | number, method: string) {
        this.events ??= {}
        this.events[event] ??= []
        this.events[event].push((...args: any[]) => {
            return (this as any)[method](this.__owner,...args)
        })
    }
}

export const gel_component={
    normalize_deep(
        val:GELComponent<any>,
        sort?:(a:GELComponent<any>,b:GELComponent<any>)=>number
    ):GELComponent<any>{
        const result:GELComponent<any>[]=[]
        const ids=new Set<string>()
        const refs=new Set<GELComponent<any>>()
        const visiting=new Set<GELComponent<any>>()

        const visit=(component:GELComponent<any>)=>{
            if(visiting.has(component))return
            if(component.id_string!==undefined){
                if(ids.has(component.id_string))return
                ids.add(component.id_string)
            }else{
                if(refs.has(component))return
                refs.add(component)
            }

            visiting.add(component)

            for(const ext of component.extensions??[]){
                visit(ext)
            }

            visiting.delete(component)
            result.push(component)
        }

        for(const ext of val.extensions??[]){
            visit(ext)
        }

        if(sort)result.sort(sort)

        val.extensions=result

        const names=new Set<string>(val.string_names??[])
        if(val.id_string!==undefined)names.add(val.id_string)

        for(const component of result){
            if(component.id_string!==undefined)names.add(component.id_string)
            for(const name of component.string_names??[])names.add(name)
        }

        val.string_names=[...names]

        return val
    },

    insert_deep(
        val:GELComponent<any>,
        other:GELComponent<any>,
        sort?:(a:GELComponent<any>,b:GELComponent<any>)=>number
    ):GELComponent<any>{
        val.extensions??=[]
        val.extensions.push(other)

        this.normalize_deep(val,sort)

        return val
    },

    merge_deep(...components:GELComponent<any>[]):GELComponent<any>{
        const ret:GELComponent<any>={
            events:{},
            methods:{},
            extensions:[],
            string_names:[],
        }

        const ids=new Set<string>()
        const refs=new Set<GELComponent<any>>()
        const visiting=new Set<GELComponent<any>>()
        const names=new Set<string>()

        const visit=(component:GELComponent<any>)=>{
            if(visiting.has(component))return

            if(component.id_string!==undefined){
                if(ids.has(component.id_string))return
                ids.add(component.id_string)
            }else{
                if(refs.has(component))return
                refs.add(component)
            }

            visiting.add(component)

            // Primeiro processa as dependências.
            for(const ext of component.extensions??[]){
                visit(ext)
            }

            visiting.delete(component)

            // Depois incorpora o próprio componente.
            if(component.id_string!==undefined){
                names.add(component.id_string)
            }

            for(const name of component.string_names??[]){
                names.add(name)
            }

            if(component.events){
                for(const key in component.events){
                    const event=component.events[key]
                    const list=Array.isArray(event)?event:[event]
                    ret.events![key]??=[]
                    const target=ret.events![key] as GELEvent<any>[]
                    target.push(...list)
                }
            }

            if(component.methods){
                Object.assign(ret.methods!,component.methods)
            }
        }

        for(const component of components){
            visit(component)
        }

        ret.string_names=[...names]

        return ret
    },
}

export const gel_events={
    none:0,
    bind:1,
    unbind:2,
    create:3,
    registry:4,
    unregistry:5,
    layer_set:6,
    update_collider:7,
    destroy:8,
    tick:9,
    physics_tick:10,
    render:11,
    net_encode:12,
    net_decode:13,
    net_update:14,
    checkpoint_encode:15,
    checkpoint_decode:16,
    last:17,
} satisfies Record<string,number>
// Base Game Element 2D
export class BaseGEL{
    __events:Map<number|string,GELEvent<any>[]>=new Map()
    __owner:any=this
    __components:Map<string,GELComponent<any>>=new Map()

    
    static async emit_event_await(obj:BaseGEL,signal: string|number, ...args:any[]): Promise<void> {
        const e=obj.__events.get(signal)
        if(!e)return
        switch(args.length){
            case 0:
                await Promise.all(e.map((e)=>e()))
                return
            case 1:{
                const a=args[0]
                await Promise.all(e.map((e)=>e(a)))
                return
            }
            case 2:{
                const a=args[0],b=args[1]
                await Promise.all(e.map((e)=>e(a,b)))
                return
            }
            case 3:{
                const a=args[0],b=args[1],c=args[2]
                await Promise.all(e.map((e)=>e(a,b,c)))
                return
            }
            default:
                await Promise.all(e.map((e)=>e(...args)))
        }
    }

    add_component(component: GELComponent<any>,overwrite_methods:boolean=true){
        if(component.id_string!==undefined){
            if(this.__components.has(component.id_string))return
            this.__components.set(component.id_string,component)
        }
        if(component.string_names){
            for(const c of component.string_names){
                if(!this.__components.has(c))this.__components.set(c,component)
            }
        }

        if(component instanceof DynamicGELComponent){
            component.__owner = this.__owner;
        }
        if(component.extensions)for(const c of component.extensions){
            this.add_component(c)
        }
        const events = component.events ?? {};
        for (const key in events) {
            const event = Number.isNaN(Number(key))?key:Number(key)
            if(Array.isArray(events[key]))this.on(event, ...events[key])
            else this.on(event, events[key])
        }
        if(component.methods){
            for(const key in component.methods){
                if(overwrite_methods){
                    const val:GELMethod<any>=component.methods[key].bind(this.__owner)
                    if((this as any)[key]!==undefined)val._super=(this as any)[key]
                    ;(this as any)[key]=val
                }else{
                    if((this as any)[key]===undefined)component.methods[key].bind(this.__owner)
                }
            }
        }

        const bind=component.events?.[gel_events.bind]
        if(bind){
            if(typeof bind==="function")bind.call(this)
            else for(const cb of bind)cb.call(this)
        }
        return events;
    }
    emit_event(event:string|number,...args:any[]){
        const e=this.__events.get(event)
        if(!e)return
        switch(args.length){
            case 0:
                for(let i=0;i<e.length;i++)e[i]()
                return
            case 1:{
                const a=args[0]
                for(let i=0;i<e.length;i++)e[i](a)
                return
            }
            case 2:{
                const a=args[0],b=args[1]
                for(let i=0;i<e.length;i++)e[i](a,b)
                return
            }
            case 3:{
                const a=args[0],b=args[1],c=args[2]
                for(let i=0;i<e.length;i++)e[i](a,b,c)
                return
            }
            default:
                for(let i=0;i<e.length;i++)e[i](...args)
        }
    }
    emit_event_arg_sequence(event:string|number,arg?:any){
        const e=this.__events.get(event)
        if(e){
            for(const cb of e){
                arg=cb(arg)
            }
        }
        return arg
    }
    on(event:string|number,...ev:GELEvent<any>[]){
        if(!this.__events.has(event))this.__events.set(event,[])
        for(const e of ev){
            this.__events.get(event)!.push(e.bind(this))
        }
    }
    don(event:string|number,ev:GELEvent<any>){
        if(!this.__events.has(event))this.__events.set(event,[])
        ev=ev.bind(this)
        this.__events.get(event)!.push()
        return ev
    }
    son(event:string|number,value:string){
        this.on(event,(this as any)[value] as GELEvent<Object>)
        if(!this.__events.has(event))this.__events.set(event,[])
    }
    off(event:string|number,value:GELEvent<any>){
        if(this.__events.has(event)){
            const arr=this.__events.get(event)!
            const val=arr.indexOf(value)
            if(val!==-1)arr.splice(val,1)
        }
    }
}

export class BaseGELO extends BaseGEL{
    net_id!:number
    name_id?:string

    instance_type:number=0

    net_type:string|number=0
    net_dirty:boolean=false
    net_dirty_full:boolean=false
    net_cache:boolean=true
}
export class GELOManager<GELO extends BaseGELO=BaseGELO>{
    name_id:Partial<Record<string,GELO>>={}
    net_id:Record<number,GELO>={}

    registry_gelo_cb?:(gelo:GELO)=>void

    make_gelo_net_cb?:(tp:number)=>GELO|undefined
    make_gelo_checkpoint_cb?:(tp:number,stream:Stream)=>GELO|undefined

    generate_object_id():number{
        let ret=0
        do {
            ret = random.id()
        } while (this.net_id[ret]||ret===0)
        return ret
    }
    registry(gelo:GELO,id?:number){
        if(id===undefined)id=this.generate_object_id()
        this.net_id[id]=gelo
        gelo.net_id=id
        if(gelo.name_id!==undefined)this.name_id[gelo.name_id]=gelo
        this.registry_gelo_cb?.(gelo)
        gelo.emit_event(gel_events.registry)
        return gelo
    }
    unregistry(gelo?:GELO){
        if(!gelo||this.net_id[gelo.net_id]!==gelo)return
        gelo.emit_event(gel_events.unregistry)
        delete this.net_id[gelo.net_id]
        if(gelo.name_id!==undefined)delete this.name_id[gelo.name_id]
    }
    clear(){
        for(const k in this.net_id)this.unregistry(this.net_id[k])
    }

    net_encode_gelo(gelo: GELO, stream: Stream, full: boolean, args?: any) {
        const size_pos = stream.index

        stream.write_uint24(0)

        const start = stream.index

        stream.write_id(gelo.net_id)
        stream.write_uint8(gelo.instance_type)
        stream.write_boolean_group(full)

        gelo.emit_event(gel_events.net_encode, stream, full, args)

        const end = stream.index

        stream.index = size_pos
        stream.write_uint24(end - start)
        stream.index = end
    }
    net_proccess_gelo(stream: Stream): GELO | undefined {
        const size = stream.read_uint24()

        const start = stream.index
        const end = start + size

        let tp: number | undefined

        try {
            if (end > stream.data.length) {
                throw new Error(`Invalid GELO packet size: ${size}`)
            }

            const id = stream.read_id() as number
            tp = stream.read_uint8()

            let gelo:GELO|undefined = this.net_id[id]
            if (!gelo) {
                gelo = this.make_gelo_net_cb?.(tp)
                if (!gelo) {
                    throw new Error(
                        `Cannot create GELO type=${tp} id=${id}`
                    )
                }

                this.registry(gelo, id)
            }

            if (gelo.instance_type !== tp) {
                throw new Error(
                    `GELO type mismatch: id=${id}, expected=${gelo.instance_type}, received=${tp}`
                )
            }

            const [full] = stream.read_boolean_group()
            gelo.emit_event(gel_events.net_decode, stream, full)

            return gelo
        } catch (e) {
            console.error(e)
        } finally {
            if (stream.index !== end) {
                console.warn(
                    `GELO size mismatch (${stream.index - start}/${size}) tp:${tp}`
                )
            }

            stream.index = end
        }
    }

    net_encode_list(gelos:GELO[],stream:Stream,full:boolean,args?:any){
        stream.write_uint16(gelos.length)
        for(const g of gelos){
            this.net_encode_gelo(g,stream,full,args)
        }
    }
    net_proccess_list(stream:Stream){
        const length=stream.read_uint16()
        for(let i=0;i<length;i++){
            this.net_proccess_gelo(stream)
        }
    }

    call_all(event:string|number,...args:any){
        for(const g in this.net_id){
            this.net_id[g].emit_event(event,...args)
        }
    }
    tick(dt:number,net_update?:boolean){
        for(const g in this.net_id){
            this.net_id[g].emit_event(gel_events.tick,dt)
            if(net_update)this.net_id[g].emit_event(gel_events.net_update,dt)
        }
    }
}

export interface GELOEncoderGroupConfig<GELO extends BaseGELO=BaseGELO>{
    cache?:boolean
    always?:boolean
    filter?:(gelo:GELO,args?:any)=>boolean
}
export interface GELOEncodeOptions{
    full?:boolean
    args?:any
}
export interface GELOEncodeEntry extends GELOEncodeOptions{
    type:string|number
}
interface GELOEncoderCache<GELO extends BaseGELO>{
    data:Uint8Array
    count:number
    deleted:Uint8Array
    deleted_count:number
    gelos:GELO[]
    dirty:boolean[]
}
interface GELOEncoderGroup<GELO extends BaseGELO>{
    config:GELOEncoderGroupConfig<GELO>
    known:Set<number>
    full?:GELOEncoderCache<GELO>
    part?:GELOEncoderCache<GELO>
}
export class GELOEncoder<GELO extends BaseGELO=BaseGELO>{
    manager:GELOManager<GELO>
    groups=new Map<string|number,GELOEncoderGroup<GELO>>()
    private buffer=new DynamicStream(1024)

    constructor(manager:GELOManager<GELO>){
        this.manager=manager
    }
    define_group(type:string|number,config:GELOEncoderGroupConfig<GELO>={}){
        this.groups.set(type,{config,known:new Set()})
        return this
    }
    members(type:string|number):GELO[]{
        const ret:GELO[]=[]
        for(const k in this.manager.net_id){
            const g=this.manager.net_id[k]
            if(Array.isArray(g.net_type))for(const t of g.net_type){
                if(t===type){
                    ret.push(g)
                    break
                }
            }
            else if(g.net_type===type)ret.push(g)
        }
        return ret
    }
    gelos(type:string|number,args?:any):GELO[]{
        const filter=this.groups.get(type)?.config.filter
        const members=this.members(type)
        return filter?members.filter((g)=>filter(g,args)):members
    }
    encode(stream:Stream,entries:string|number|GELOEncodeEntry[],options:GELOEncodeOptions={}):number{
        const list=Array.isArray(entries)?entries:[{type:entries,...options}]
        const parts=list.map((e)=>this.encode_group(e))

        let count=0
        stream.write_uint16(parts.reduce((a,p)=>a+p.count,0))
        for(const p of parts)stream.write_bytes(p.data)
        stream.write_uint16(parts.reduce((a,p)=>a+p.deleted_count,0))
        for(const p of parts){
            stream.write_bytes(p.deleted)
            count+=p.count+p.deleted_count
        }
        return count
    }
    private encode_group(entry:GELOEncodeEntry):GELOEncoderCache<GELO>{
        const group=this.groups.get(entry.type)
        if(!group)throw new Error(`GELO group ${entry.type} not defined`)
        const full=entry.full??false
        const gelos=this.gelos(entry.type,entry.args)
        const cache=group.config.cache===true&&entry.args===undefined&&gelos.every((g)=>g.net_cache)
        const dirty=full?[]:gelos.map((g)=>g.net_dirty||g.net_dirty_full||!group.known.has(g.net_id))
        if(cache){
            const cached=full?group.full:group.part
            if(cached&&cached.gelos.length===gelos.length&&cached.gelos.every((g,i)=>g===gelos[i]&&(full||cached.dirty[i]===dirty[i])))return cached
        }

        const buf=this.buffer
        buf.clear()
        let count=0
        for(let i=0;i<gelos.length;i++){
            const g=gelos[i]
            if(!full&&!group.config.always&&!dirty[i])continue
            this.manager.net_encode_gelo(g,buf,full||g.net_dirty_full||!group.known.has(g.net_id),entry.args,)
            count++
        }
        const data=buf.data.slice(0,buf.length)

        buf.clear()
        let deleted_count=0
        if(!full){
            const members=new Set(this.members(entry.type).map((g)=>g.net_id))
            for(const id of group.known){
                if(members.has(id))continue
                buf.write_id(id)
                deleted_count++
            }
        }
        const ret:GELOEncoderCache<GELO>={data,count,deleted:buf.data.slice(0,buf.length),deleted_count,gelos,dirty}
        if(cache){
            if(full)group.full=ret
            else group.part=ret
        }
        return ret
    }
    net_update(type?:string|number,args?:any){
        for(const [t,group] of this.groups){
            if(type!==undefined&&t!==type)continue
            const members=this.members(t)
            const ids=new Set(members.map((g)=>g.net_id))
            let changed=group.config.always===true||ids.size!==group.known.size
            for(const id of ids)if(!group.known.has(id))changed=true
            for(const g of (args===undefined?members:this.gelos(t,args))){
                if(g.net_dirty||g.net_dirty_full)changed=true
                g.net_dirty=false
                g.net_dirty_full=false
            }
            group.known=ids
            group.part=undefined
            if(changed)group.full=undefined
        }
    }
}
export class GELODecoder<GELO extends BaseGELO=BaseGELO>{
    manager:GELOManager<GELO>
    constructor(manager:GELOManager<GELO>){
        this.manager=manager
    }
    decode(stream:Stream){
        const count=stream.read_uint16()
        for(let i=0;i<count;i++)this.manager.net_proccess_gelo(stream)
        const deleted=stream.read_uint16()
        for(let i=0;i<deleted;i++)this.manager.unregistry(this.manager.net_id[stream.read_id()])
    }
}
