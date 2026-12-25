const {contextBridge,ipcRenderer}=require("electron")

contextBridge.exposeInMainWorld("electronAPI",{
    isBinary:()=>ipcRenderer.invoke("is-binary"),
    make_dir:(path)=>ipcRenderer.invoke("fs-make-dir",path),
    readFile:path=>ipcRenderer.invoke("fs-read",path),
    writeFile:(path,content)=>ipcRenderer.invoke("fs-write",path,content),
    readFileB:path=>ipcRenderer.invoke("fs-read-b",path),
    writeFileB:(path,content)=>ipcRenderer.invoke("fs-write-b",path,content),
    exist:path=>ipcRenderer.invoke("fs-exist",path),
    listDir:path=>ipcRenderer.invoke("fs-list",path),
    remove:path=>ipcRenderer.invoke("fs-remove",path),
    fullscreen:enable=>ipcRenderer.invoke("fullscreen",enable),
    toggle_dev_mode:()=>ipcRenderer.invoke("dev_mode")
})