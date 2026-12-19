// Servidor simples do Leonida Explorer (sem instalar nada além do Node)
const http=require('http'),fs=require('fs'),path=require('path');
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml'};
const root=__dirname,port=8765;
http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';const f=path.join(root,path.normalize(p));if(!f.startsWith(root)){s.writeHead(403);return s.end()}
fs.readFile(f,(e,d)=>{if(e){s.writeHead(404);return s.end('não encontrado')}s.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});s.end(d)})}).listen(port,'127.0.0.1',()=>console.log('Leonida Explorer rodando em http://localhost:'+port+'  (feche esta janela para desligar)'));
