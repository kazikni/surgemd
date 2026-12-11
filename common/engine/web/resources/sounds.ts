import { SignalManager } from "../../core/math/utils.ts"
import { v2, Vec2 } from "../../core/math/vec2.ts"
import { type Sound } from "./resources.ts";

export interface ReverbOptions{
    sound:Sound
    volume?:number
    echo_volume?:number
    echo_delay?:number
    echo_lowpass?:number
    stereo_spread?:number
}
export type ReverbSend=Sound|ReverbOptions

export interface SoundPlaybackOptions{
    volume?: number
    loop?: boolean
    delay?: number
    offset?: number

    position?: Vec2

    max_distance?: number
    ref_distance?: number

    spatial?: boolean

    bus?: string

    reverbs?: ReverbSend[]

    cull?: boolean

    on_complete?:()=>void
    on_stop?:()=>void
}
export enum VoiceState{
    free,
    playing,
    stopping
}
const SMOOTH_TIME=0.015
const STOP_FADE=0.05
const CULL_MAX_DURATION=3

interface ReverbChain{
    nodes:AudioNode[]
    echo?:GainNode
    ir_duration:number
    echo_delay:number
    stereo_spread:number
}

export class AudioBus {
    name:string
    gain:GainNode
    compressor?:DynamicsCompressorNode
    volume=1

    constructor(public ctx: AudioContext, public destination: AudioNode,name: string) {
        this.name = name
        this.gain = ctx.createGain()
        this.gain.gain.value = 1
        this.gain.connect(destination)
    }
    set_volume(volume: number) {
        volume = Math.max(0, volume)
        this.volume = volume
        this.gain.gain.cancelScheduledValues(this.ctx.currentTime)
        this.gain.gain.setTargetAtTime(volume,this.ctx.currentTime,0.03)
    }
    add_compressor(){
        if(this.compressor)return
        this.compressor = this.ctx.createDynamicsCompressor()
        this.compressor.threshold.value=-12
        this.compressor.knee.value=12
        this.compressor.ratio.value=4
        this.compressor.attack.value=0.003
        this.compressor.release.value=0.25
        this.gain.disconnect()
        this.gain.connect(this.compressor)
        this.compressor.connect(this.destination)
    }
    destroy() {
        try {
            this.gain.disconnect()
        } catch {}
        try {
            this.compressor?.disconnect()
        } catch {}
        this.compressor = undefined
    }
}

export class SpatialAudioSystem {
    listener_position:Vec2=v2(0,0)
    compute_pan(source:Vec2,maxDistance:number):number{
        maxDistance = Math.max(maxDistance, 0.001)
        const dx = source.x - this.listener_position.x
        return Math.max(-1,Math.min(1,dx/maxDistance))
    }
    compute_volume(source:Vec2,maxDistance:number,refDistance=1):number{
        maxDistance=Math.max(maxDistance,0.001)
        refDistance=Math.max(0.001,Math.min(refDistance,maxDistance))
        const dist=v2.distance(source,this.listener_position)
        if(dist<=refDistance)return 1
        const t=(dist-refDistance)/(maxDistance-refDistance)
        const clamped = Math.max(0,Math.min(1,t))
        return Math.pow(1-clamped,2)
    }
}

export class AudioInstance {
    state: VoiceState = VoiceState.free
    sound?: Sound
    controller?:SoundController
    source?: AudioBufferSourceNode
    gain: GainNode
    pan: StereoPannerNode
    reverbs: ReverbChain[]=[]

    id:number=0

    started_at=0
    offset=0
    slice_start=0
    slice_duration=0

    loop = false
    spatial = true

    position?: Vec2
    base_volume = 1

    max_distance = 20
    ref_distance = 1

    stopping = false

    on_complete?:(instance:AudioInstance)=>void
    on_stop?:(instance:AudioInstance)=>void

    constructor(public engine: AudioEngine,public ctx: AudioContext){
        this.gain=ctx.createGain()
        this.pan=ctx.createStereoPanner()
        this.gain.connect(this.pan)
    }

    play(sound:Sound,bus:AudioBus,options:SoundPlaybackOptions={},controller?:SoundController){
        this.stop(true)
        if(!sound.buffer)return

        this.controller=controller
        this.sound=sound
        this.loop=!!options.loop
        this.position=options.position
        this.spatial=options.spatial??true

        this.base_volume=(options.volume??1)*(sound.volume??1)
        this.max_distance=Math.max(options.max_distance??20,0.001)
        this.ref_distance=Math.min(Math.max(options.ref_distance??1,0.001),this.max_distance)

        this.on_complete=options.on_complete
        this.on_stop=options.on_stop

        this.slice_start=sound.slice?.start ?? 0
        this.slice_duration=sound.slice?.duration ?? sound.buffer.duration
        this.offset=options.offset ?? 0

        if(this.slice_duration>0){
            if(this.loop){
                this.offset%=this.slice_duration
                if(this.offset<0)this.offset+=this.slice_duration
            }else{
                this.offset=Math.max(0,Math.min(this.offset,this.slice_duration))
            }
        }

        this.pan.connect(bus.gain)
        const used=new Set<Sound>()
        for(const r of options.reverbs??[]){
            const opts:ReverbOptions="sound" in r?r:{sound:r}
            if(used.has(opts.sound))continue
            used.add(opts.sound)
            const chain=this.create_reverb(opts,bus.gain)
            if(chain)this.reverbs.push(chain)
        }

        const source=this.ctx.createBufferSource()
        this.source=source
        source.buffer=sound.buffer
        source.loop=this.loop
        if(sound.slice){
            source.loopStart=this.slice_start
            source.loopEnd=this.slice_start+this.slice_duration
        }
        source.connect(this.gain)
        source.onended=()=>{
            if(this.source!==source)return
            const stopped=this.stopping
            this.finish(!stopped)
        }

        const now=this.ctx.currentTime
        this.started_at=now+Math.max(0,options.delay??0)
        this.state=VoiceState.playing
        this.stopping=false
        this.update_volume(true)
        source.start(this.started_at,this.slice_start+this.offset,this.loop?undefined:(this.slice_duration-this.offset))
    }

    create_reverb(opts:ReverbOptions,destination:AudioNode):ReverbChain|undefined{
        const impulse=this.engine.sound_buffer(opts.sound)
        if(!impulse)return
        const ctx=this.ctx
        const stereo_spread=impulse.numberOfChannels===1?(opts.stereo_spread??0):0
        const echo_delay=opts.echo_volume?Math.max(opts.echo_delay??0.01,0.01):0

        const input=ctx.createGain()
        input.gain.value=(opts.volume??1)*(opts.sound.volume??1)
        if(stereo_spread){
            input.channelCount=1
            input.channelCountMode="explicit"
        }
        const convolver=ctx.createConvolver()
        convolver.buffer=impulse
        this.pan.connect(input)
        input.connect(convolver)
        const chain:ReverbChain={nodes:[input,convolver],ir_duration:impulse.duration,echo_delay,stereo_spread}

        if(opts.echo_volume){
            const echo=ctx.createGain()
            echo.gain.value=opts.echo_volume
            const lowpass=ctx.createBiquadFilter()
            lowpass.type="lowpass"
            lowpass.frequency.value=opts.echo_lowpass??3000
            const delay=ctx.createDelay(echo_delay)
            delay.delayTime.value=echo_delay
            convolver.connect(echo)
            echo.connect(lowpass)
            lowpass.connect(delay)
            delay.connect(convolver)
            chain.echo=echo
            chain.nodes.push(echo,lowpass,delay)
        }
        if(stereo_spread){
            const spread=ctx.createDelay(stereo_spread)
            spread.delayTime.value=stereo_spread
            const merger=ctx.createChannelMerger(2)
            convolver.connect(merger,0,0)
            convolver.connect(spread)
            spread.connect(merger,0,1)
            merger.connect(destination)
            chain.nodes.push(spread,merger)
        }else{
            convolver.connect(destination)
        }
        return chain
    }
    release_reverbs(immediate:boolean){
        const chains=this.reverbs
        this.reverbs=[]
        if(chains.length===0)return
        const kill=(c:ReverbChain)=>{
            for(const n of c.nodes){
                try{n.disconnect()}catch{}
            }
        }
        if(immediate){
            for(const c of chains)kill(c)
            return
        }
        const now=this.ctx.currentTime
        let tail=0
        for(const c of chains){
            c.echo?.gain.setValueAtTime(0,now+c.ir_duration)
            tail=Math.max(tail,c.ir_duration*2+c.echo_delay+c.stereo_spread)
        }
        setTimeout(()=>{
            for(const c of chains)kill(c)
        },(tail+0.1)*1000)
    }

    compute_volume(): number {
        let volume=this.base_volume*(this.controller?.volume??1)
        if (this.spatial && this.position){
            volume*=this.engine.spatial.compute_volume(this.position,this.max_distance,this.ref_distance)
        }
        return volume<0.003?0:volume
    }
    update_volume(immediate:boolean=false){
        if(this.state !== VoiceState.playing)return
        const volume=this.compute_volume()
        const pan=this.spatial&&this.position?this.engine.spatial.compute_pan(this.position,this.max_distance):0
        const now=this.ctx.currentTime
        if(immediate){
            this.gain.gain.cancelScheduledValues(now)
            this.gain.gain.setValueAtTime(volume,now)
            this.pan.pan.cancelScheduledValues(now)
            this.pan.pan.setValueAtTime(pan,now)
            return
        }
        this.gain.gain.setTargetAtTime(volume,now,SMOOTH_TIME)
        this.pan.pan.setTargetAtTime(pan,now,SMOOTH_TIME)
    }
    update() {
        this.update_volume()
    }
    stop(immediate=false,fade:number=STOP_FADE) {
        if(this.state===VoiceState.free)return
        const source=this.source
        if(!source){
            this.finish(false,immediate)
            return
        }
        if(immediate||fade<=0){
            this.stopping=true
            try{
                source.onended=null
                source.stop()
            }catch{}
            this.finish(false,true)
            return
        }
        if(this.stopping)return
        this.stopping=true
        this.state=VoiceState.stopping

        const now=this.ctx.currentTime
        const end=now+fade
        this.gain.gain.cancelScheduledValues(now)
        this.gain.gain.setValueAtTime(this.gain.gain.value,now)
        this.gain.gain.linearRampToValueAtTime(0,end)
        try{
            source.stop(end)
        }catch{
            this.finish(false)
        }
    }
    finish(completed:boolean=true,immediate:boolean=false) {
        if(this.state === VoiceState.free)return

        this.state=VoiceState.free
        this.stopping = false

        const cb=completed?this.on_complete:this.on_stop
        this.on_complete=undefined
        this.on_stop=undefined

        if(this.source){
            this.source.onended=null
            try{this.source.disconnect()}catch{}
            this.source=undefined
        }
        this.release_reverbs(immediate)
        try{this.pan.disconnect()}catch{}

        if(this.controller?.voice===this)this.controller.voice=undefined
        this.controller=undefined
        this.sound=undefined
        this.position=undefined
        this.started_at=0
        this.offset=0

        this.gain.gain.cancelScheduledValues(this.ctx.currentTime)
        this.gain.gain.value=0

        if(cb){
            try{cb(this)}catch(e){console.error(e)}
        }
    }

    get_offset(): number {
        if(this.state === VoiceState.free) return 0
        const pos=this.offset+Math.max(0,this.ctx.currentTime-this.started_at)
        if(this.slice_duration<=0)return pos
        if(this.loop)return pos%this.slice_duration
        return Math.min(pos,this.slice_duration)
    }
}

export class SoundController {
    bus?: string
    voice?: AudioInstance
    volume:number=1
    pending?:{sound:Sound,options:SoundPlaybackOptions}

    destroyed:boolean=false

    constructor(public engine: AudioEngine,bus?: string) {
        this.bus = bus
    }

    get running(): boolean {
        return this.voice?.controller===this&&this.voice.state===VoiceState.playing
    }
    get offset(): number {
        return this.running?this.voice!.get_offset():0
    }
    get sound():Sound|undefined{
        return this.running?this.voice!.sound:this.pending?.sound
    }
    set(sound?: Sound | null,options: SoundPlaybackOptions = {}){
        if(!sound){
            this.pending=undefined
            this.stop()
            return
        }
        if(this.running&&this.voice!.sound===sound)return
        this.stop()
        const opts={bus:this.bus,...options}
        if(!this.engine.can_play){
            this.pending={sound,options:opts}
            return
        }
        this.pending=undefined
        this.voice=this.engine.play(sound,opts,this)
    }
    resume_pending(){
        if(!this.pending||this.destroyed)return
        const p=this.pending
        this.pending=undefined
        this.set(p.sound,p.options)
    }
    stop(immediate = false) {
        const voice=this.voice
        this.voice=undefined
        if(voice&&voice.controller===this)voice.stop(immediate)
    }
    update() {
        if(this.voice&&(this.voice.controller!==this||this.voice.state===VoiceState.free)){
            this.voice = undefined
        }
    }
    set_position(position: Vec2) {
        if (!this.running) return
        this.voice!.position = position
        this.voice!.update_volume()
    }
}

export class AudioEngine {
    ctx: AudioContext
    master_bus: AudioBus
    buses = new Map<string, AudioBus>()

    voices: AudioInstance[] = []
    max_voices=128

    spatial: SpatialAudioSystem
    signals = new SignalManager()
    unlocked = false

    controllers:Partial<Record<string,SoundController>>={}

    private buffer_cache=new WeakMap<Sound,AudioBuffer>()
    private warned_buses=new Set<string>()

    constructor() {
        // deno-lint-ignore no-explicit-any
        this.ctx = new ((self as any).AudioContext || (self as any).webkitAudioContext)()

        this.master_bus = new AudioBus(
            this.ctx,
            this.ctx.destination,
            "master"
        )

        this.master_bus.add_compressor()
        this.spatial = new SpatialAudioSystem()

        this.init_unlock()
    }

    get can_play():boolean{
        return this.unlocked&&this.ctx.state==="running"
    }

    create_bus(name: string): AudioBus {
        this.buses.get(name)?.destroy()
        const bus = new AudioBus(
            this.ctx,
            this.master_bus.gain,
            name
        )
        this.buses.set(name, bus)
        return bus
    }

    get_bus(name: string): AudioBus {
        if(name==="master")return this.master_bus
        const bus=this.buses.get(name)
        if(bus)return bus
        if(!this.warned_buses.has(name)){
            this.warned_buses.add(name)
            console.warn(`Audio bus "${name}" not found, using master`)
        }
        return this.master_bus
    }

    play(sound?: Sound,options: SoundPlaybackOptions = {},controller?:SoundController):AudioInstance|undefined{
        if(!sound?.buffer)return
        if(!this.can_play)return
        const bus=this.get_bus(options.bus ?? "master")
        if((options.cull??true)&&!options.loop&&options.spatial!==false&&options.position){
            const duration=(sound.slice?.duration??sound.buffer.duration)-(options.offset??0)
            if(duration<=CULL_MAX_DURATION){
                const v=(options.volume??1)*(sound.volume??1)*this.spatial.compute_volume(options.position,Math.max(options.max_distance??20,0.001),options.ref_distance??1)
                if(v<0.003)return
            }
        }
        const voice=this.allocate_audio()
        voice.play(sound,bus,options,controller)
        if(voice.state===VoiceState.free)return
        this.voices.push(voice)
        return voice
    }

    create_controller(bus?: string,id?:string) {
        const key=id??bus??"_controller"
        const old=this.controllers[key]
        if(old){
            old.stop(true)
            old.destroyed=true
        }
        const controller=new SoundController(this, bus)
        this.controllers[key]=controller
        return controller
    }

    allocate_audio(): AudioInstance {
        if(this.voices.length>=this.max_voices){
            let victim:AudioInstance|undefined
            for(const v of this.voices){
                if(v.state===VoiceState.free)continue
                if(v.loop||v.controller)continue
                if(!victim||v.compute_volume()<victim.compute_volume()||(v.compute_volume()===victim.compute_volume()&&v.started_at<victim.started_at))victim=v
            }
            victim??=this.voices[0]
            victim.stop(true)
            const i=this.voices.indexOf(victim)
            if(i!==-1)this.voices.splice(i,1)
        }
        return new AudioInstance(this,this.ctx)
    }

    sound_buffer(sound:Sound):AudioBuffer|undefined{
        if(!sound.buffer)return
        if(!sound.slice)return sound.buffer
        const cached=this.buffer_cache.get(sound)
        if(cached)return cached
        const src=sound.buffer
        const start=Math.floor(sound.slice.start*src.sampleRate)
        const length=Math.max(1,Math.min(Math.floor(sound.slice.duration*src.sampleRate),src.length-start))
        const out=this.ctx.createBuffer(src.numberOfChannels,length,src.sampleRate)
        for(let c=0;c<src.numberOfChannels;c++){
            out.copyToChannel(src.getChannelData(c).subarray(start,start+length),c)
        }
        this.buffer_cache.set(sound,out)
        return out
    }
    create_impulse(id:string,duration:number=2,decay:number=3,channels:number=2):Sound{
        const rate=this.ctx.sampleRate
        const length=Math.max(1,Math.floor(duration*rate))
        const buffer=this.ctx.createBuffer(channels,length,rate)
        for(let c=0;c<channels;c++){
            const data=buffer.getChannelData(c)
            for(let i=0;i<length;i++){
                data[i]=(Math.random()*2-1)*Math.pow(1-i/length,decay)
            }
        }
        return {id,src:id,volume:1,buffer}
    }

    update() {
        for(const c in this.controllers){
            const ctl=this.controllers[c]
            if(!ctl)continue
            if(ctl.destroyed){
                ctl.stop(true)
                delete this.controllers[c]
                continue
            }
            ctl.update()
        }
        for(let i=0;i<this.voices.length;i++){
            const v=this.voices[i]
            if(v.state===VoiceState.free){
                this.voices.splice(i--,1)
                continue
            }
            v.update()
        }
    }

    set_listener_position(position: Vec2) {
        this.spatial.listener_position = position
    }

    set_master_volume(volume: number) {
        this.master_bus.set_volume(volume)
    }

    init_unlock() {
        const events=["pointerdown","pointerup","touchend","click","keydown"]
        const unlock=async()=>{
            if(this.ctx.state!=="running"){
                try{
                    await this.ctx.resume()
                }catch{}
            }
            if(this.ctx.state==="running")on_running()
        }
        const on_running=()=>{
            for(const e of events)removeEventListener(e,unlock)
            const first=!this.unlocked
            this.unlocked=true
            if(first)this.signals.emit("unlock")
            for(const c in this.controllers)this.controllers[c]?.resume_pending()
        }
        const listen=()=>{
            for(const e of events)addEventListener(e,unlock)
        }
        this.ctx.addEventListener?.("statechange",()=>{
            if(this.ctx.state==="running")on_running()
            else listen()
        })
        if(this.ctx.state==="running")on_running()
        else listen()
    }
}