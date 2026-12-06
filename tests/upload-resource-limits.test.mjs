import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';
const require=createRequire(import.meta.url), cache=new Map();
function load(path, extra={}) { if(cache.has(path)&&!Object.keys(extra).length)return cache.get(path); const loadedModule={exports:{}};
 const code=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','module','exports',code)(id=>extra[id]??(id.startsWith('@/')?load(id.slice(2)+'.ts'):require(id)),loadedModule,loadedModule.exports);
 if(!Object.keys(extra).length)cache.set(path,loadedModule.exports); return loadedModule.exports; }
const {MAX_UPLOAD_FILE_BYTES,assertUploadFormData}=load('lib/uploads/limits.ts');
test('multipart budget counts all files and text, including metadata, before sending',()=>{
 const f=new FormData();f.set('file',new File([Buffer.alloc(MAX_UPLOAD_FILE_BYTES)],'a.xlsx'));f.set('sheetName','Producto Perfumes');assert.doesNotThrow(()=>assertUploadFormData(f));
 f.set('another',new File(['x'],'b.png'));assert.throws(()=>assertUploadFormData(f),/sumar/);
 const text=new FormData();text.set('value','ñ'.repeat(65537));assert.throws(()=>assertUploadFormData(text),/formulario/);
});
test('many multipart entries and long filenames fail closed',()=>{const f=new FormData();for(let i=0;i<129;i++)f.append('item','');assert.throws(()=>assertUploadFormData(f),/formulario/);const g=new FormData();g.set('file',new File(['x'],'a'.repeat(257)));assert.throws(()=>assertUploadFormData(g),/nombre/);});

test('image and proof limits agree and size errors allow a corrected submission',()=>{
 const images=readFileSync('lib/products/product-image-files.ts','utf8'),form=readFileSync('components/admin/products/product-form.tsx','utf8');
 assert.match(images,/MAX_PRODUCT_IMAGE_UPLOAD_BYTES = 3 \* 1024 \* 1024/);assert.match(form,/error instanceof UploadLimitError/);assert.match(form,/retryMode: "new"/);
});
