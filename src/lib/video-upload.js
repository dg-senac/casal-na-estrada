export const LIMITE_VIDEO = 20 * 1024 * 1024;
/** Validação de contêiner, não de codec. H.264/AAC é recomendado para celulares. */
export async function validarVideo(arquivo) {
  if (!arquivo || !/\.mp4$/i.test(arquivo.name || '') || !['','video/mp4'].includes(arquivo.type)) throw new Error('Selecione um arquivo .mp4.');
  if (arquivo.size < 16 || arquivo.size > LIMITE_VIDEO) throw new Error('O vídeo deve ter até 20 MB e não pode estar vazio.');
  const bytes = new Uint8Array(await arquivo.slice(0,64).arrayBuffer());
  const texto = new TextDecoder('ascii').decode(bytes);
  if (texto.slice(4,8) !== 'ftyp' || !/(isom|iso[2-9]|mp4[12]|avc1|M4V |dash)/.test(texto.slice(8))) throw new Error('O arquivo não parece ser um MP4 compatível. Exporte em MP4 (H.264/AAC).');
}

/** O campo persistido é uma referência estável; nunca URL blob ou token. */
export function montarUploadVideo(bloco, {enviar, ocupado = () => {}, vigente = () => true}) {
  const input=bloco.querySelector('[data-video-input]');
  const valor=bloco.querySelector('[data-video-valor]');
  const status=bloco.querySelector('[data-video-status]');
  const previa=bloco.querySelector('video');
  const remover=bloco.querySelector('[data-video-remover]');
  const verPrevia=bloco.querySelector('[data-video-previa]');
  let previaSolicitada=false;
  let enviando=false;
  const mostrar=()=>{
    if(previa){if(valor.value && previaSolicitada){previa.setAttribute('src',valor.value);previa.hidden=false;}else{previa.removeAttribute('src');previa.hidden=true;}}
    if(remover)remover.disabled=!valor.value;
    if(verPrevia)verPrevia.disabled=!valor.value;
  };
  verPrevia?.addEventListener('click',()=>{previaSolicitada=true;mostrar();});
  remover?.addEventListener('click',()=>{if(enviando)return;valor.value='';mostrar();status.textContent='Vídeo removido deste formulário. Salve para confirmar.';});
  input.addEventListener('change',async()=>{
    const arquivo=input.files?.[0];if(!arquivo || enviando)return;
    enviando=true;ocupado(1);input.disabled=true;if(remover)remover.disabled=true;
    try{
      await validarVideo(arquivo);
      if(!vigente()||!bloco.isConnected)return;
      status.textContent='Enviando vídeo… aguarde antes de salvar.';
      const referencia=await enviar(arquivo);
      if(!vigente()||!bloco.isConnected)return;
      valor.value=referencia;mostrar();status.textContent='Vídeo enviado. Salve o registro para confirmar.';
    }catch(erro){if(vigente()&&bloco.isConnected)status.textContent=erro.message || 'Falha no envio. O vídeo anterior foi mantido.';}
    finally{enviando=false;ocupado(-1);input.disabled=false;input.value='';if(remover)remover.disabled=!valor.value;}
  });
  mostrar();
}
