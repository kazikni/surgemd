import {FileManager} from "common/engine/core.ts"
import { FileHandle } from "common/engine/core/definition/file.ts";
declare global{
    interface Window{
        electronAPI:{
            isBinary:()=>Promise<boolean>
            make_dir:(path:string)=>Promise<void>
            readFile:(path:string)=>Promise<string>
            writeFile:(path:string,content:string)=>Promise<void>
            readFileB:(path:string)=>Promise<string>
            writeFileB:(path:string,content:string)=>Promise<void>
            listDir:(path:string)=>Promise<string[]>
            remove:(path:string)=>Promise<void>
            fullscreen:(enable:boolean)=>Promise<void>
            toggle_dev_mode:()=>Promise<void>
            exist:(path:string)=>Promise<boolean>
        }
        androidAPI?: {
            isBinary: () => boolean;
            fullscreen: (enable: boolean) => void;
        };
    }
}
export const is_binary_computer=typeof self.electronAPI==="undefined"?false:await self.electronAPI.isBinary()
export const is_binary_mobile = typeof self.androidAPI !== "undefined";
export const is_binary=is_binary_computer||is_binary_mobile

export class BinFileManager extends FileManager{
    override is_file(path: string): Promise<boolean> {
      throw new Error("Method not implemented.");
    }
    override remove(path: string): Promise<void> {
        return self.electronAPI.remove(path)
    }
    override open(path: string, mode: "r" | "w" | "rw"): Promise<FileHandle> {
      throw new Error("Method not implemented.");
    }
    override is_directory(path: string): Promise<boolean> {
      throw new Error("Method not implemented.");
    }
    override make_dir(path: string): Promise<void> {
        return self.electronAPI.make_dir(path)
    }
    async read_file(path:string):Promise<string>{
        return await self.electronAPI.readFile(path)
    }
    async write_file(path:string,content:string):Promise<void>{
        await self.electronAPI.writeFile(path,content)
    }
    async read_fileb(path:string):Promise<Uint8Array>{
        const b64=await self.electronAPI.readFileB(path)
        const bin=atob(b64)
        const arr=new Uint8Array(bin.length)
        for(let i=0;i<bin.length;i++){
            arr[i]=bin.charCodeAt(i)
        }
        return arr
    }
    async write_fileb(path:string,content:Uint8Array):Promise<void>{
        let bin=""
        for(let i=0;i<content.length;i++){
            bin+=String.fromCharCode(content[i])
        }
        await self.electronAPI.writeFileB(path,btoa(bin))
    }
    async list_dir(path:string):Promise<string[]>{
        return await self.electronAPI.listDir(path)
    }

    override exist(path: string): Promise<boolean> {
        return self.electronAPI.exist(path)
    }
}


export function download_file(name:string,data:Uint8Array){
    const url=URL.createObjectURL(new Blob([data as Uint8Array<ArrayBuffer>],{type:"application/octet-stream"}))
    const a=document.createElement("a")
    a.href=url
    a.download=name
    document.body.appendChild(a)
    a.click()
    setTimeout(()=>{
        URL.revokeObjectURL(url)
        a.remove()
    },1000)
}
let is_fullscreen=false
export function set_full_screen(enable:boolean){
    is_fullscreen=enable
    if(is_binary){
        self.electronAPI.fullscreen(enable)
    }else{
        if(enable){
            if(!document.fullscreenElement){
                document.documentElement.requestFullscreen().catch(()=>{})
            }
        }else{
            if(document.fullscreenElement){
                document.exitFullscreen().catch(()=>{})
            }
        }
    }
}
if(is_binary){
    document.addEventListener("keydown", e=>{
        if(e.key==="F11"){
            is_fullscreen=!is_fullscreen
            set_full_screen(is_fullscreen)
        }else if(e.key==="F12"){
            self.electronAPI.toggle_dev_mode()
        }
    })
}