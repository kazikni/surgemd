import { ClientsManager } from "./client.ts";
import { BasicSocket } from "common/engine/core.ts"
export interface SignalMessage{
    type:"offer"|"answer"|"ice"|"leave"
    from?:string
    to?:string
    data?:any
}
export class P2PSignal{
    ws:WebSocket
    ready:Promise<void>
    on_message?:(m:SignalMessage)=>void
    constructor(url:string){
        this.ws=new WebSocket(url)
        this.ready=new Promise((res,rej)=>{
            this.ws.onopen=()=>res()
            this.ws.onerror=()=>rej(new Error("signal failed"))
        })
        this.ws.onmessage=(e)=>this.on_message?.(JSON.parse(e.data))
    }
    send(m:SignalMessage){
        this.ws.send(JSON.stringify(m))
    }
    close(){
        this.ws.close()
    }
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
            this.readyState=this.CLOSED
            this.onclose?.()
        }
        this.close=(code,reason)=>{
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
export class AdvClientsManager extends ClientsManager{
    signal?:P2PSignal
    ice:RTCIceServer[]=[]
    peers=new Map<string,RTCPeerConnection>()
    queues=new Map<string,Promise<void>>()

    async host(signal_url:string,ice:RTCIceServer[]){
        this.ice=ice
        this.signal=new P2PSignal(signal_url)
        await this.signal.ready
        this.signal.on_message=(m)=>this.enqueue(m)
    }
    add_peer(socket:BasicSocket){
        this.fake_connect_other_s(socket)
    }
    close_host(){
        for(const pc of this.peers.values())pc.close()
        this.peers.clear()
        this.signal?.close()
    }

    private enqueue(m:SignalMessage){
        const id=m.from!
        const last=this.queues.get(id)??Promise.resolve()
        this.queues.set(id,last.then(()=>this.handle(m)).catch(console.error))
    }
    private async handle(m:SignalMessage){
        const id=m.from!
        if(m.type==="offer"){
            const pc=new RTCPeerConnection({iceServers:this.ice})
            this.peers.set(id,pc)
            pc.onicecandidate=(e)=>{
                if(e.candidate)this.signal!.send({type:"ice",to:id,data:e.candidate.toJSON()})
            }
            pc.ondatachannel=(e)=>{
                const socket=new P2PSocket(e.channel)
                if(socket.readyState===socket.OPEN)this.add_peer(socket)
                else e.channel.addEventListener("open",()=>this.add_peer(socket),{once:true})
            }
            pc.onconnectionstatechange=()=>{
                if(pc.connectionState==="failed"||pc.connectionState==="closed"){
                    pc.close()
                    this.peers.delete(id)
                }
            }
            await pc.setRemoteDescription(m.data)
            const answer=await pc.createAnswer()
            await pc.setLocalDescription(answer)
            this.signal!.send({type:"answer",to:id,data:pc.localDescription!.toJSON()})
        }else if(m.type==="ice"){
            await this.peers.get(id)?.addIceCandidate(m.data)
        }else if(m.type==="leave"){
            this.peers.get(id)?.close()
            this.peers.delete(id)
        }
    }
}
export async function connect_p2p(signal_url:string,ice:RTCIceServer[]):Promise<P2PSocket>{
    const signal=new P2PSignal(signal_url)
    await signal.ready

    const pc=new RTCPeerConnection({iceServers:ice})
    const channel=pc.createDataChannel("game",{ordered:true})
    const socket=new P2PSocket(channel)

    pc.onicecandidate=(e)=>{
        if(e.candidate)signal.send({type:"ice",to:"host",data:e.candidate.toJSON()})
    }

    let queue=Promise.resolve()
    signal.on_message=(m)=>{
        queue=queue.then(async()=>{
            if(m.type==="answer")await pc.setRemoteDescription(m.data)
            else if(m.type==="ice")await pc.addIceCandidate(m.data)
        }).catch(console.error)
    }

    await pc.setLocalDescription(await pc.createOffer())
    signal.send({type:"offer",to:"host",data:pc.localDescription!.toJSON()})

    await new Promise<void>((res,rej)=>{
        const timer=setTimeout(()=>rej(new Error("p2p timeout")),15000)
        channel.addEventListener("open",()=>{
            clearTimeout(timer)
            res()
        },{once:true})
        pc.addEventListener("connectionstatechange",()=>{
            if(pc.connectionState==="failed"){
                clearTimeout(timer)
                rej(new Error("p2p failed"))
            }
        })
    })
    signal.close()
    return socket
}