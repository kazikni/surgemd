const{app,protocol,net}=require("electron")
const{createWindow}=require("./common.js")

const path=require("path")
const{pathToFileURL}=require("url")

app.whenReady().then(()=>{
    protocol.handle("app",request=>{
        const url=new URL(request.url)
        let pathname=decodeURIComponent(url.pathname)
        if(pathname==="/")pathname="/index.html"
        const filePath=path.normalize(path.join(__dirname,"../main",pathname))
        return net.fetch(pathToFileURL(filePath).toString())
    })

    createWindow()
})