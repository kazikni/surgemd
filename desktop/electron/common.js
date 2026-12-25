const{ipcMain,net,protocol,app,session,BrowserWindow,Menu}=require("electron")

const fsp=require("fs/promises")
const fs=require("fs")
const path = require("path")

app.setPath("userData",path.join(app.getPath("temp"),"surgemd-userdata"))
app.on("before-quit",()=>session.defaultSession.clearStorageData())
protocol.registerSchemesAsPrivileged([{
    scheme:"app",
    privileges:{
        standard:true,
        secure:true,
        supportFetchAPI:true,
        corsEnabled:true,
        stream:true
    }
}])

function createWindow(){
    const win=new BrowserWindow({
        width:1280,
        height:720,
        autoHideMenuBar: true,
        webPreferences:{
            devTools:true,
            autoplayPolicy: "no-user-gesture-required",
            preload:path.join(__dirname,"preload.js")
        }
    })

    ipc_start(win)

    win.loadURL("app://index.html")
    Menu.setApplicationMenu(null)

    win.webContents.on("did-fail-load",(e,code,desc,url)=>{
        console.error("Failed:",code,desc,url)
    })
}

function ipc_start(win){
    ipcMain.handle("is-binary",()=>true)
    ipcMain.handle("fs-make-dir",(_,path)=>fsp.mkdir(path))
    ipcMain.handle("fs-read",async(_,path)=>{
        try{
            await fsp.access(path)
            return await fsp.readFile(path,"utf8")
        }catch{
            if(path.charAt(0)!=="/")path="/"+path
            return await (await net.fetch("app://index.html/"+path)).text()
        }
    })
    ipcMain.handle("fs-write",async(_,path,content)=>{
        await fsp.writeFile(path,content,{encoding:"utf8"})
    })
    ipcMain.handle("fs-read-b",async(_,path)=>{
        try{
            await fsp.access(path)
            return (await fsp.readFile(path)).toString("base64")
        }catch{
            if(path.charAt(0)!=="/")path="/"+path
            return await (await net.fetch("app://index.html/"+path)).text().toString("base64")
        }
    })
    ipcMain.handle("fs-write-b",async(_,path,content)=>{
        await fsp.writeFile(path,Buffer.from(content,"base64"))
    })
    ipcMain.handle("fs-exist",async(_,path)=>{
        try{
            await fsp.access(path)
            return true
        }catch{
            return false
        }
    })
    ipcMain.handle("fs-list",async(_,path)=>{
        return await fsp.readdir(path)
    })
    ipcMain.handle("fs-remove",async(_,path)=>{
        await fsp.unlink(path)
    })
    ipcMain.handle("fullscreen",async(_,enable)=>{
        win?.setFullScreen?.(enable)
    })
    ipcMain.handle("dev_mode",async(_)=>{
        win?.webContents?.openDevTools?.()
    })
}
module.exports = {createWindow}