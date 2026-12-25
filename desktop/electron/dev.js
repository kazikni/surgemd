const {app,protocol,net} = require("electron")
const{createWindow}=require("./common.js")
const path = require("path")
const main_url="http://localhost:3000"
app.whenReady().then(()=>{
    protocol.handle("app",request=>{
        const url=new URL(request.url)
        let pathname=decodeURIComponent(url.pathname)
        if(pathname==="/")pathname="/index.html"
        return net.fetch(main_url+pathname)
    })

    createWindow()
})