import { useEffect, useId, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Aperture, ArrowUpRight, Check, CircleHelp, Copy, Gift, Hand, ImagePlus, Images,
  Loader2, Mouse, Music2, Pause, PenLine, Play, Settings2, Share2, Snowflake, Sparkles, Trash2,
  TreePine, Upload, X,
} from 'lucide-react'
import { dateCountdown, defaultPhotos, localRead, localWrite, photoStorage } from './data'
import { defaultTrack, useSound } from './sound'
import { HandController } from './hand'
import { Intro } from './intro'
import { createShareLink, exportPosterPng, loadGift, loadGiftAudio, makeQrDataUrl, readHashGift } from './share'
import { SnowArena } from './snow/SnowArena'
import './styles.css'

const lite=new URLSearchParams(location.search).has('lite')
const initialSettings={
  particles:lite?1500:6000,boxes:lite?80:220,bells:lite?80:220,
  primary:'#ffd98a',accent:'#ff5964',box1:'#a02a41',box2:'#2d7561',bellColor:'#f2c14e',
}
const emptyHand={x:.5,y:.5,present:false,gesture:'idle'}
const storageKeys={name:'aurora-noel:name',message:'aurora-noel:message',removed:'ct_removed_defaults'}
let sceneModule
const loadScene=()=>sceneModule??=import('./scene')

function Countdown() {
  const [now,setNow]=useState(()=>new Date())
  useEffect(()=>{
    const timer=setInterval(()=>setNow(new Date()),1000)
    return ()=>clearInterval(timer)
  },[])
  const {festive,values}=dateCountdown(now)
  return <div className="countdown" aria-label="圣诞倒计时">
    <div className="countdown-label"><span/>{festive?'今天是圣诞节':'距离圣诞节'}<span/></div>
    <div className="countdown-digits">
      {values.map((value,index)=><div className="countdown-unit" key={index}>
        <strong>{String(value).padStart(2,'0')}</strong><span>{['天','时','分','秒'][index]}</span>
      </div>)}
    </div>
  </div>
}

function FileButton({ accept, multiple, onFiles, children, className='' }) {
  const input=useRef(null)
  return <>
    <button type="button" className={'secondary '+className} onClick={()=>input.current?.click()}>{children}</button>
    <input tabIndex={-1} hidden type="file" ref={input} accept={accept} multiple={multiple} onChange={event=>{
      onFiles(Array.from(event.target.files??[]))
      event.target.value=''
    }}/>
  </>
}

function Color({label,value,onChange}) {
  return <label className="color-control">
    <span>{label}</span>
    <input type="color" aria-label={label} value={value} onChange={e=>onChange(e.target.value)}/>
  </label>
}
function Range({label,value,min,max,step,onChange}) {
  const id=useId()
  return <div className="range-control">
    <span><label htmlFor={id}>{label}</label><output htmlFor={id}>{value.toLocaleString('zh-CN')}</output></span>
    <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={e=>onChange(Number(e.target.value))}/>
  </div>
}

const THEME_PRESETS = [
  { id: 'classic', label: '极光松夜', dot: '#28c796', primary: '#ffd98a', accent: '#ff5964', box1: '#a02a41', box2: '#2d7561', bellColor: '#f2c14e' },
  { id: 'pink', label: '粉金星河', dot: '#f598ba', primary: '#ffd1e1', accent: '#ff8fb8', box1: '#b84774', box2: '#e7b5c6', bellColor: '#ffe3b3' },
  { id: 'ice', label: '冰晶雪境', dot: '#8ad4ff', primary: '#d9f2ff', accent: '#80c8ff', box1: '#275987', box2: '#a8d3f0', bellColor: '#e8f6ff' },
  { id: 'velvet', label: '鎏金丝绒', dot: '#f0b84f', primary: '#ffe08a', accent: '#d93844', box1: '#7d1822', box2: '#c7973c', bellColor: '#ffd573' },
]

function Settings({settings,setSettings,mode,setMode,sound}) {
  const set=(key,value)=>setSettings(previous=>({...previous,[key]:value}))
  const applyPreset=(preset)=>setSettings(previous=>({...previous,primary:preset.primary,accent:preset.accent,box1:preset.box1,box2:preset.box2,bellColor:preset.bellColor}))
  return <>
    <section className="panel-section">
      <h3>风格预设</h3>
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'8px'}}>
        {THEME_PRESETS.map(preset=>{
          const active=settings.primary===preset.primary&&settings.box1===preset.box1
          return <button key={preset.id} type="button" className="secondary" onClick={()=>applyPreset(preset)}
            style={{display:'flex',alignItems:'center',gap:'8px',justifyContent:'flex-start',padding:'9px 12px',borderColor:active?'rgba(245,215,150,.72)':undefined,background:active?'rgba(245,215,150,.14)':undefined}}>
            <span style={{width:'11px',height:'11px',borderRadius:'99px',background:preset.dot,boxShadow:`0 0 8px ${preset.dot}`}}/>
            <span>{preset.label}</span>
          </button>
        })}
      </div>
    </section>
    <section className="panel-section">
      <h3>圣诞音乐</h3>
      <div className="track">
        <button type="button" className="track-play" data-sound-toggle aria-label={sound.playing?'暂停音乐':'播放音乐'} onClick={sound.toggle}>
          {sound.playing?<Pause size={17}/>:<Play size={17}/>}
        </button>
        <div className="track-meta"><span>当前曲目</span><strong title={sound.title}>{sound.title}</strong></div>
      </div>
      {sound.failed&&<p className="notice" role="status">曲目无法播放，请试试其他音频文件。</p>}
      <FileButton accept="audio/*" onFiles={files=>sound.upload(files[0])}><Upload size={15}/> 上传本地音乐</FileButton>
    </section>
    <section className="panel-section">
      <h3>展示模式</h3>
      <div className="segmented" aria-label="展示模式">
        <button onClick={()=>setMode('tree')} aria-pressed={mode==='tree'}><TreePine size={15}/> 圣诞树</button>
        <button onClick={()=>setMode('float')} aria-pressed={mode==='float'}><Sparkles size={15}/> 星光漂浮</button>
      </div>
    </section>
    <section className="panel-section">
      <h3>星光粒子</h3>
      <Range label="粒子数量" min={1000} max={10000} step={500} value={settings.particles} onChange={value=>set('particles',value)}/>
      <div className="colors">
        <Color label="主色" value={settings.primary} onChange={value=>set('primary',value)}/>
        <Color label="点缀色" value={settings.accent} onChange={value=>set('accent',value)}/>
      </div>
    </section>
    <section className="panel-section">
      <h3>礼物盒与彩球</h3>
      <Range label="礼物盒数量" min={0} max={600} step={1} value={settings.boxes} onChange={value=>set('boxes',value)}/>
      <Range label="彩球数量" min={0} max={600} step={1} value={settings.bells} onChange={value=>set('bells',value)}/>
      <div className="colors">
        <Color label="礼盒主色" value={settings.box1} onChange={value=>set('box1',value)}/>
        <Color label="礼盒点缀" value={settings.box2} onChange={value=>set('box2',value)}/>
        <Color label="彩球主色" value={settings.bellColor} onChange={value=>set('bellColor',value)}/>
      </div>
    </section>
  </>
}

const titles={settings:'圣诞布置',gallery:'回忆相册',name:'祝福与分享',help:'操作指南'}
function Panel({kind,close,children}) {
  const ref=useRef(null)
  useEffect(()=>{
    const dialog=ref.current
    if(!dialog.open)dialog.showModal()
    return ()=>{if(dialog.open)dialog.close()}
  },[])
  return <dialog className="panel" ref={ref} aria-labelledby="panel-title"
    onCancel={event=>{event.preventDefault();close()}}
    onClick={event=>{if(event.target===event.currentTarget)close()}}>
    <div className="panel-inner">
      <header className="panel-heading">
        <h2 id="panel-title">{titles[kind]}</h2>
        <button type="button" className="icon-button" aria-label="关闭面板" onClick={close}><X size={19}/></button>
      </header>
      <div className="panel-content">{children}</div>
    </div>
  </dialog>
}

function BlessingForm({name,message,removed,settings,mode,onSave,onClose}) {
  const [draftName,setDraftName]=useState(name)
  const [draftMessage,setDraftMessage]=useState(message)
  const [link,setLink]=useState('')
  const [qrUrl,setQrUrl]=useState('')
  const [busy,setBusy]=useState(false)
  const [notice,setNotice]=useState('')
  const [copied,setCopied]=useState(false)
  const field=useRef(null)
  useEffect(()=>{field.current?.focus()},[])
  const nextName=()=>draftName.trim().replace(/\s+/g,' ')
  const nextMessage=()=>draftMessage.trim().replace(/\s+/g,' ')||'愿今夜的星光，落在你身旁。'
  const preview=(nextName()?nextName()+'，':'')+nextMessage()
  async function generate() {
    setBusy(true); setNotice(''); setLink(''); setQrUrl(''); setCopied(false)
    const payload={name:nextName(),message:nextMessage()}
    onSave(payload)
    try {
      const result=await createShareLink({...payload,removed,settings,mode})
      setLink(result.url)
      const qr=await makeQrDataUrl(result.url)
      setQrUrl(qr)
    } catch {
      setNotice('生成失败，请稍后重试。')
    } finally {
      setBusy(false)
    }
  }
  function savePoster() {
    const ok=exportPosterPng({name:nextName(),message:nextMessage()})
    setNotice(ok?'已导出竖版高清圣诞海报 PNG！':'导出失败，请稍后重试。')
  }
  async function copyLink() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(()=>setCopied(false),1800) }
    catch { setNotice('复制失败，请手动选中链接复制。') }
  }
  async function shareLink() {
    if(!navigator.share)return copyLink()
    try { await navigator.share({title:'我的圣诞树',text:preview,url:link}) } catch {}
  }
  return <div className="blessing-form">
    <section className="panel-section">
      <h3>祝福对象</h3>
      <input ref={field} className="text-field" value={draftName} maxLength={24}
        placeholder="输入名字（可留空）" autoComplete="off" onChange={event=>setDraftName(event.target.value)}/>
      <h3 className="field-title">祝福语</h3>
      <textarea className="text-field" value={draftMessage} maxLength={60} rows={3}
        placeholder="写下想对朋友说的话" onChange={event=>setDraftMessage(event.target.value)}/>
      <p className="name-preview">{preview}</p>
      <div className="name-actions">
        <button type="button" className="secondary" onClick={()=>{onSave({name:nextName(),message:nextMessage()});onClose()}}>
          保存祝福
        </button>
      </div>
    </section>
    <section className="panel-section">
      <h3>分享给朋友（零后端直链 + 二维码）</h3>
      <p className="share-hint">祝福语、配色预设与展示模式将直接编码进专属链接中，无需注册或服务器，永久有效。</p>
      <div style={{display:'flex',gap:'8px',flexWrap:'wrap'}}>
        <button type="button" className="primary share-generate" onClick={generate} disabled={busy} style={{flex:'1 1 160px'}}>
          {busy?<Loader2 className="share-spin" size={16}/>:<Share2 size={16}/>}{busy?'正在生成…':'生成链接与二维码'}
        </button>
        <button type="button" className="secondary" onClick={savePoster} style={{padding:'10px 14px'}}>
          <ArrowUpRight size={15}/>导出海报
        </button>
      </div>
      {link&&<div className="share-result">
        <input readOnly value={link} onFocus={event=>event.target.select()} aria-label="分享链接"/>
        <button type="button" className="secondary" onClick={copyLink}>
          {copied?<Check size={15}/>:<Copy size={15}/>}{copied?'已复制':'复制'}
        </button>
        {navigator.share&&<button type="button" className="secondary" onClick={shareLink}><Share2 size={15}/>分享</button>}
      </div>}
      {qrUrl&&<div style={{marginTop:'10px',display:'flex',flexDirection:'column',alignItems:'center',gap:'6px',padding:'10px',borderRadius:'12px',background:'rgba(255,255,255,0.05)',border:'1px solid rgba(255,255,255,0.1)'}}>
        <img src={qrUrl} alt="专属二维码" style={{width:'136px',height:'136px',borderRadius:'8px',background:'#fdf8ef',padding:'5px'}}/>
        <span style={{fontSize:'11px',opacity:.74}}>手机扫码即可点亮你的极光圣诞树</span>
      </div>}
      {notice&&<p className="notice">{notice}</p>}
    </section>
  </div>
}

function Gallery({items,upload,remove,notice,readOnly}) {
  return <div className="gallery-panel">
    <p>{readOnly?'这是好友分享的相册，照片不会保存到你的浏览器。':'添加照片后，相框会出现在树旁。照片仅保存在当前浏览器。'}</p>
    {!readOnly&&<FileButton accept="image/jpeg,image/png,image/webp" multiple onFiles={upload}><ImagePlus size={16}/> 上传照片</FileButton>}
    {notice&&<p className="notice" role="status">{notice}</p>}
    <div className="gallery-grid">
      {items.map(item=><figure className="gallery-tile" key={item.id}>
        <img src={item.url} alt={item.name} loading="lazy"/>
        {!readOnly&&<button type="button" className="remove-photo" aria-label={'删除 '+item.name} onClick={()=>remove(item)}><Trash2 size={15}/></button>}
      </figure>)}
    </div>
    {!items.length&&<p className="gallery-empty">相册里还没有照片。</p>}
  </div>
}

function Help() {
  return <div className="help-list">
    <p><Mouse size={19}/><span><strong>旋转和缩放</strong>拖动画面旋转，滚轮或双指缩放。</span></p>
    <p><Sparkles size={19}/><span><strong>星光绽放</strong>按住画面让星光散开，松手后回到树上。</span></p>
    <p><Images size={19}/><span><strong>查看照片</strong>悬停或轻点相框可翻转拉近。用拇指和食指捏合可抓住照片，分开手指可放回。</span></p>
    <p><Hand size={19}/><span><strong>手势控制</strong>开启摄像头后，用食指移动光标，张开手掌或捏合绽放星光。</span></p>
  </div>
}

function App({ onSwitchToArena }) {
  const [intro,setIntro]=useState(true)
  const [revealing,setRevealing]=useState(false)
  const [name,setName]=useState(()=>localRead(storageKeys.name,''))
  const [message,setMessage]=useState(()=>localRead(storageKeys.message,'愿今夜的星光，落在你身旁。'))
  const [panel,setPanel]=useState(null)
  const [mode,setMode]=useState('tree')
  const [settings,setSettings]=useState(initialSettings)
  const [tracking,setTracking]=useState(false)
  const [cameraStatus,setCameraStatus]=useState('off')
  const [status,setStatus]=useState('idle')
  const [error,setError]=useState(false)
  const [defaults]=useState(defaultPhotos)
  const [removed,setRemoved]=useState(()=>localRead(storageKeys.removed,[]))
  const [uploads,setUploads]=useState([])
  const [notice,setNotice]=useState('')
  const [gift,setGift]=useState(null)
  const [giftState,setGiftState]=useState('idle')
  const view=useRef(null), world=useRef(null), hand=useRef(emptyHand), audio=useRef(0), photoUrls=useRef(new Set())
  const sound=useSound(audio)
  const giftActive=Boolean(gift)
  const displayName=giftActive?gift.name:name
  const displayMessage=giftActive?gift.message:message
  const activeRemoved=giftActive?gift.removed:removed
  const photos=[...defaults.filter(item=>!activeRemoved.includes(item.id)),...(giftActive?gift.photos:uploads)]
  const sceneSettings=useRef(null)
  sceneSettings.current={settings,photos,mode}

  useEffect(()=>{loadScene().catch(()=>{})},[])

  useEffect(()=>{
    let cancelled=false
    photoStorage('getAll').then(items=>{
      if(cancelled)return
      setUploads(items.map(item=>{
        const url=URL.createObjectURL(item.blob)
        photoUrls.current.add(url)
        return {...item,url}
      }))
    }).catch(()=>{})
    return ()=>{
      cancelled=true
      for(const url of photoUrls.current)URL.revokeObjectURL(url)
      photoUrls.current.clear()
    }
  },[])

  useEffect(()=>{
    if(!revealing)return
    let cancelled=false
    loadScene().then(({createWorld})=>{
      if(cancelled)return
      const latest=sceneSettings.current
      world.current=createWorld(view.current,{lite,config:latest.settings,hand,audio,onStatus:setStatus})
      world.current.photos(latest.photos)
      world.current.setMode(latest.mode)
    }).catch(error=>{
      if(cancelled)return
      console.error(error)
      setError(true)
    })
    return ()=>{cancelled=true;world.current?.dispose();world.current=null}
  },[revealing])
  useEffect(()=>{
    const hashGift=readHashGift()
    if(hashGift){
      setGift(hashGift)
      if(hashGift.settings)setSettings(prev=>({...prev,...hashGift.settings}))
      if(hashGift.mode)setMode(hashGift.mode)
      setGiftState('ready')
      return
    }
    const id=new URLSearchParams(location.search).get('gift')
    if(!id)return
    let cancelled=false
    setGiftState('loading')
    loadGift(id).then(data=>{
      if(cancelled)return
      setGift({
        name:data.name||'',
        message:data.message||'愿今夜的星光，落在你身旁。',
        removed:Array.isArray(data.removed)?data.removed:[],
        photos:(data.photos||[]).map((photo,index)=>({
          id:'gift-'+index,name:photo.name||'照片',url:photo.data,gift:true,
        })),
      })
      setGiftState('ready')
      if(data.hasAudio) {
        loadGiftAudio(id).then(blob=>{
          if(cancelled)return
          const url=URL.createObjectURL(blob)
          sound.setSource(url,data.audioName||'好友分享的音乐')
        }).catch(()=>{})
      }
    }).catch(error=>{
      if(cancelled)return
      setGiftState(error.message==='expired'?'expired':'error')
    })
    return ()=>{cancelled=true}
  },[])
  useEffect(()=>{world.current?.config(settings)},[settings])
  useEffect(()=>{world.current?.setMode(mode)},[mode])
  useEffect(()=>{world.current?.photos(photos)},[defaults,removed,uploads,gift])

  async function uploadPhotos(files) {
    const valid=files.filter(file=>['image/jpeg','image/png','image/webp'].includes(file.type)
      ||(!file.type&&/\.(jpe?g|png|webp)$/i.test(file.name)))
    if(!valid.length){if(files.length)setNotice('请选择 JPG、PNG 或 WEBP 格式的照片。');return}
    const results=await Promise.all(valid.map(async file=>{
      const preview=URL.createObjectURL(file)
      try{
        const image=new Image()
        image.src=preview
        await image.decode()
      }catch{
        URL.revokeObjectURL(preview)
        return null
      }
      const record={id:crypto.randomUUID?.()??Date.now()+'-'+Math.random().toString(36).slice(2),name:file.name,blob:file}
      let persisted=true
      try{await photoStorage('put',record)}catch{persisted=false}
      photoUrls.current.add(preview)
      return {...record,url:preview,persisted}
    }))
    const pictures=results.filter(Boolean)
    setUploads(current=>[...current,...pictures])
    setNotice(pictures.length!==files.length?'部分文件无法作为照片读取。':pictures.some(item=>!item.persisted)?'浏览器未能保存部分照片，刷新后可能丢失。':'')
  }
  async function deletePhoto(item) {
    if(item.default) {
      setRemoved(current=>{
        const next=[...current,item.id]
        localWrite(storageKeys.removed,next)
        return next
      })
      return
    }
    if(item.persisted!==false) {
      try{await photoStorage('delete',item.id)}
      catch{setNotice('照片未能删除，请重试。');return}
    }
    setUploads(current=>current.filter(photo=>photo.id!==item.id))
    photoUrls.current.delete(item.url)
    URL.revokeObjectURL(item.url)
  }
  function saveBlessing(next) {
    const value=(next.name||'').trim().replace(/\s+/g,' ')
    const wish=(next.message||'').trim().replace(/\s+/g,' ')||'愿今夜的星光，落在你身旁。'
    setName(value)
    setMessage(wish)
    localWrite(storageKeys.name,value)
    localWrite(storageKeys.message,wish)
  }
  function toggleHand() {
    setCameraStatus(tracking?'off':'loading')
    setTracking(!tracking)
  }
  const gestureLabel={idle:'静待星光',burst:'绽放',hover:'悬停'}[status]
  return <div className="app" data-lite={lite} onPointerDownCapture={event=>{
    if(!event.target.closest('[data-sound-toggle]'))sound.unlock()
  }}>
    <audio ref={sound.element} src={defaultTrack} preload="auto" loop playsInline/>
    <div className="world" ref={view}/>
    {revealing&&<>
      <div className="scene-shade" aria-hidden="true"/>
      <header className="topbar">
        <div className="brand"><div className="brand-icon"><Snowflake size={23} strokeWidth={1.35}/></div><span>Aurora <em>Noël</em></span></div>
        <div className="header-actions">
          <button
            type="button"
            className="status"
            onClick={onSwitchToArena}
            style={{cursor:'pointer',background:'linear-gradient(135deg,rgba(214,69,80,.88),rgba(233,118,79,.88))',borderColor:'rgba(255,232,190,.55)',color:'#fff'}}
          >
            <Snowflake size={14}/><span>雪地大雪仗</span>
          </button>
          <div className="status" data-active={status!=='idle'} aria-live="polite">
            <span className="status-dot"/><span>{mode==='tree'?'圣诞树':'星光漂浮'}</span><i/><span>{gestureLabel}</span>{lite&&<small>LITE</small>}
          </div>
          <button type="button" className="icon-button music-toggle" data-sound-toggle aria-label={sound.playing?'暂停音乐':'播放音乐'}
            title={sound.playing?'暂停音乐':'播放音乐'} onClick={sound.toggle} aria-pressed={sound.playing}>
            {sound.playing?<Pause size={17}/>:<Music2 size={19}/>}
          </button>
        </div>
      </header>
      <main className="hero">
        <div className="hero-copy">
          {giftState==='loading'&&<p className="gift-badge">正在加载好友的祝福…</p>}
          {giftState==='error'&&<p className="gift-badge is-error">分享链接已失效或不存在</p>}
          {giftState==='expired'&&<p className="gift-badge is-error">这份分享已过期</p>}
          {giftActive&&<p className="gift-badge"><Gift size={13}/>来自 {gift.name||'朋友'} 的圣诞分享</p>}
          <h1 lang="en">Merry <em>Christmas</em></h1>
          <p className={'hero-wish'+(displayName?' is-personal':'')}>
            {displayName?<><strong>{displayName}</strong>，{displayMessage}</>:displayMessage}
          </p>
          <div className="hero-actions">
            <Countdown/>
            {giftActive
              ?<button type="button" className="name-button" onClick={()=>location.assign(location.pathname)}>
                <Gift size={13}/>我也要做一棵<ArrowUpRight size={12} className="name-arrow"/>
              </button>
              :<button type="button" className="name-button" onClick={()=>setPanel('name')}>
                <PenLine size={13}/>{name?'编辑祝福':'定制祝福'}<ArrowUpRight size={12} className="name-arrow"/>
              </button>}
          </div>
        </div>
      </main>
      <nav className="dock" aria-label="场景工具">
        <button onClick={()=>setPanel('settings')}><Settings2 size={20}/><span>圣诞布置</span></button>
        <button onClick={()=>setPanel('gallery')}><Images size={20}/><span>回忆相册</span></button>
        <button onClick={toggleHand} aria-pressed={tracking} data-camera={cameraStatus}>
          <Hand size={20}/><span>手势控制</span>
        </button>
      </nav>
      <footer className="footer">
        <div className="quick-hints">
          <span><Mouse size={15}/><span className="mouse-text">拖动旋转 · 滚轮缩放</span><span className="touch-text">拖动旋转 · 双指缩放</span></span>
          <i/>
          <span><Sparkles size={15}/>按住绽放</span>
        </div>
        <button className="help-button" onClick={()=>setPanel('help')}><CircleHelp size={17}/><span>操作指南</span></button>
      </footer>
      <div className="mit-credit">
        Based on Aurora Noël (MIT · @wdaaaa)
      </div>
      {tracking&&<HandController currentHand={hand} onStatus={setCameraStatus}/>}
      {error&&<div className="world-error" role="alert"><Aperture size={21}/> 当前设备无法打开 3D 场景。请检查浏览器的 WebGL 支持。<a href="?lite">试用轻量模式</a></div>}
      {panel&&<Panel key={panel} kind={panel} close={()=>setPanel(null)}>
        {panel==='settings'&&<Settings settings={settings} setSettings={setSettings} mode={mode} setMode={setMode} sound={sound}/>}
        {panel==='gallery'&&<Gallery items={photos} upload={uploadPhotos} remove={deletePhoto} notice={notice} readOnly={giftActive}/>}
        {panel==='name'&&<BlessingForm name={name} message={message} removed={removed} settings={settings} mode={mode} onSave={saveBlessing} onClose={()=>setPanel(null)}/>}
        {panel==='help'&&<Help/>}
      </Panel>}
    </>}
    {intro&&<Intro name={displayName} message={displayMessage} blocked={sound.blocked} onUnlock={sound.unlock} onReveal={()=>setRevealing(true)} onFinish={()=>setIntro(false)}/>} 
  </div>
}
function Root() {
  const [viewMode, setViewMode] = useState(() => {
    const h = location.hash || ''
    const q = location.search || ''
    if (h.includes('gift=') || q.includes('gift=') || h.includes('tree')) return 'tree'
    return 'arena'
  })
  if (viewMode === 'arena') {
    return <SnowArena onSwitchToTree={() => setViewMode('tree')} />
  }
  return <App onSwitchToArena={() => setViewMode('arena')} />
}
createRoot(document.getElementById('root')).render(<Root/>)
