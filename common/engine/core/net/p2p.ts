import { BasicSocket } from "./client.ts"

export interface SignalMessage{
    type:"offer"|"answer"|"ice"|"leave"
    from?:string
    to?:string
    data?:any
}
export interface P2PSignaling{
    send_signal(m:SignalMessage):void
    on_signal?:(m:SignalMessage)=>void
}

export class P2PSocket extends BasicSocket{
    constructor(public channel:RTCDataChannel){
        super()
        channel.binaryType="arraybuffer"
        this.readyState=channel.readyState==="open"?this.OPEN:this.CONNECTING
        channel.onopen=()=>{
            this.readyState=this.OPEN
            this.onopen?.()
        }
        channel.onmessage=(ev)=>this.onmessage?.(ev)
        channel.onerror=()=>this.onerror?.(new Error("p2p channel error"))
        channel.onclose=()=>{
            if(this.readyState===this.CLOSED)return
            this.readyState=this.CLOSED
            this.onclose?.()
        }
        this.close=(code,reason)=>{
            if(this.readyState===this.CLOSED)return
            this.readyState=this.CLOSED
            channel.close()
            this.onclose?.(code,reason)
        }
    }
    override send(data:ArrayBuffer|Uint8Array|SharedArrayBuffer){
        if(this.channel.readyState!=="open")return
        this.channel.send(data as ArrayBuffer)
    }
}

export class PortSocket extends BasicSocket{
    constructor(public port:MessagePort){
        super()
        port.onmessage=(ev)=>{
            if(ev.data instanceof ArrayBuffer)this.onmessage?.(ev)
            else if(ev.data?.type==="close")this.closed()
        }
        this.close=()=>{
            if(this.readyState===this.CLOSED)return
            port.postMessage({type:"close"})
            this.closed()
        }
        this.readyState=this.OPEN
    }
    private closed(){
        if(this.readyState===this.CLOSED)return
        this.readyState=this.CLOSED
        this.port.close()
        this.onclose?.()
    }
    override send(data:ArrayBuffer|Uint8Array|SharedArrayBuffer){
        if(this.readyState!==this.OPEN)return
        const buffer=data instanceof Uint8Array?data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength) as ArrayBuffer:data as ArrayBuffer
        this.port.postMessage(buffer,[buffer])
    }
}

export function bridge_channel(channel:RTCDataChannel):MessagePort{
    const {port1,port2}=new MessageChannel()
    channel.binaryType="arraybuffer"
    let closed=false
    const close=()=>{
        if(closed)return
        closed=true
        port1.postMessage({type:"close"})
        port1.close()
        if(channel.readyState==="open"||channel.readyState==="connecting")channel.close()
    }
    channel.onmessage=(ev)=>{
        if(ev.data instanceof ArrayBuffer)port1.postMessage(ev.data,[ev.data])
    }
    channel.onclose=close
    port1.onmessage=(ev)=>{
        if(ev.data instanceof ArrayBuffer){
            if(channel.readyState==="open")channel.send(ev.data)
        }else if(ev.data?.type==="close"){
            close()
        }
    }
    return port2
}

export class P2PHost{
    peers=new Map<string,RTCPeerConnection>()
    queues=new Map<string,Promise<void>>()
    timers=new Map<string,number>()
    disconnect_timeout:number=8000
    closed=false

    constructor(public signal:P2PSignaling,public ice:RTCIceServer[],public on_peer:(id:string,channel:RTCDataChannel)=>void){
        signal.on_signal=(m)=>this.enqueue(m)
    }
    close(){
        if(this.closed)return
        this.closed=true
        this.signal.on_signal=undefined
        for(const pc of this.peers.values())pc.close()
        for(const t of this.timers.values())clearTimeout(t)
        this.peers.clear()
        this.queues.clear()
        this.timers.clear()
    }
    private remove(id:string){
        this.peers.get(id)?.close()
        this.peers.delete(id)
        this.queues.delete(id)
        clearTimeout(this.timers.get(id))
        this.timers.delete(id)
    }
    private enqueue(m:SignalMessage){
        if(this.closed||!m.from)return
        const id=m.from
        const last=this.queues.get(id)??Promise.resolve()
        this.queues.set(id,last.then(()=>this.handle(id,m)).catch(console.error))
    }
    private async handle(id:string,m:SignalMessage){
        if(this.closed)return
        switch(m.type){
            case "offer":{
                this.remove(id)
                const pc=new RTCPeerConnection({iceServers:this.ice})
                this.peers.set(id,pc)
                pc.onicecandidate=(e)=>{
                    if(e.candidate)this.signal.send_signal({type:"ice",to:id,data:e.candidate.toJSON()})
                }
                pc.ondatachannel=(e)=>{
                    const channel=e.channel
                    if(channel.readyState==="open")this.on_peer(id,channel)
                    else channel.addEventListener("open",()=>this.on_peer(id,channel),{once:true})
                }
                pc.onconnectionstatechange=()=>{
                    if(this.peers.get(id)!==pc)return
                    clearTimeout(this.timers.get(id))
                    this.timers.delete(id)
                    if(pc.connectionState==="failed"||pc.connectionState==="closed"){
                        this.remove(id)
                    }else if(pc.connectionState==="disconnected"){
                        this.timers.set(id,setTimeout(()=>{
                            if(this.peers.get(id)===pc&&pc.connectionState==="disconnected")this.remove(id)
                        },this.disconnect_timeout) as unknown as number)
                    }
                }
                await pc.setRemoteDescription(m.data)
                await pc.setLocalDescription(await pc.createAnswer())
                this.signal.send_signal({type:"answer",to:id,data:pc.localDescription!.toJSON()})
                break
            }
            case "ice":
                await this.peers.get(id)?.addIceCandidate(m.data)
                break
            case "leave":
                this.remove(id)
                break
        }
    }
}

export async function connect_p2p(signal:P2PSignaling,ice:RTCIceServer[],timeout:number=15):Promise<P2PSocket>{
    const pc=new RTCPeerConnection({iceServers:ice})
    const channel=pc.createDataChannel("game",{ordered:true})
    const socket=new P2PSocket(channel)

    pc.onicecandidate=(e)=>{
        if(e.candidate)signal.send_signal({type:"ice",to:"host",data:e.candidate.toJSON()})
    }
    let queue=Promise.resolve()
    signal.on_signal=(m)=>{
        queue=queue.then(async()=>{
            if(m.type==="answer")await pc.setRemoteDescription(m.data)
            else if(m.type==="ice")await pc.addIceCandidate(m.data)
            else if(m.type==="leave")pc.close()
        }).catch(console.error)
    }
    const channel_close=socket.close
    socket.close=(code,reason)=>{
        channel_close?.call(socket,code,reason)
        pc.close()
    }

    await pc.setLocalDescription(await pc.createOffer())
    signal.send_signal({type:"offer",to:"host",data:pc.localDescription!.toJSON()})

    try{
        await new Promise<void>((res,rej)=>{
            const timer=setTimeout(()=>rej(new Error("p2p timeout")),timeout*1000)
            channel.addEventListener("open",()=>{
                clearTimeout(timer)
                res()
            },{once:true})
            pc.addEventListener("connectionstatechange",()=>{
                if(pc.connectionState==="failed"||pc.connectionState==="closed"){
                    clearTimeout(timer)
                    rej(new Error("p2p failed"))
                }
            })
        })
    }catch(e){
        signal.on_signal=undefined
        pc.close()
        throw e
    }
    signal.on_signal=undefined
    pc.onconnectionstatechange=()=>{
        if(pc.connectionState==="failed"||pc.connectionState==="closed")socket.close?.()
    }
    return socket
}