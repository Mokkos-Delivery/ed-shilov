import {service} from './site.mjs?v=troika-1';

const $ = selector => document.querySelector(selector);
const scale = [60,62,64,65,67,69,71];
const noteNames = ['До','Ре','Ми','Фа','Соль','Ля','Си'];
const intervals = {2:'Большая секунда',4:'Большая терция',5:'Кварта',7:'Квинта',9:'Большая секста',12:'Октава'};
const modes = {
  daily:{mode:'notes',notes:scale,wave:'sine'},
  timbre:{mode:'notes',notes:scale,wave:'triangle'},
  pairs:{mode:'interval',notes:[4,5,7,12],wave:'sine'}
};
const dayNumber=()=>Math.floor(Date.now()/86400000);
const storage={
  read(name,fallback){try{return JSON.parse(localStorage.getItem('troika-'+name))??fallback;}catch{return fallback;}},
  save(name,value){try{localStorage.setItem('troika-'+name,JSON.stringify(value));return true;}catch{return false;}}
};
let progress=storage.read('note-progress',{last:-1,series:0,best:0,attempt:-1});
let context,oscillators=[],state;

function questions(notes,daily,day){
  let seed=((day+1)*2654435761)>>>0;
  const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  return Array.from({length:5},()=>notes[Math.floor((daily?next():Math.random())*notes.length)]);
}
function start(mode,daily=false){
  const day=dayNumber();
  state={...mode,daily,day,answers:questions(mode.notes,daily,day),index:0,score:0,results:[],heard:false,answered:false};
  render();
}
function label(value){
  if(state.mode==='interval')return intervals[value];
  if(state.mode==='chord')return value===3?'Минор':'Мажор';
  return noteNames[scale.indexOf(value)]||noteNames[scale.indexOf(value-12)];
}
function renderProgress(){
  Array.from($('#round-progress').children).forEach((step,index)=>{
    const result=state.results[index];
    step.className=result || (index===state.index?'current':'');
  });
}
function render(){
  $('#round').textContent=(state.daily?'Задание дня':'Тренировка')+' · '+(state.index+1)+' из 5';
  $('#streak').textContent='Серия: '+(progress.last>=dayNumber()-1?progress.series:0);
  $('#game-result').textContent='Сначала нажмите «Сыграть», затем выберите ответ.';
  const hear=$('#hear');
  $('#hear-label').textContent=state.mode==='interval'?'Сыграть интервал':state.mode==='chord'?'Сыграть аккорд':'Сыграть ноту';
  hear.disabled=false;
  $('#hint').hidden=state.mode!=='notes';
  $('#next-note').hidden=true;
  $('#practice').hidden=true;
  const notes=$('#notes');
  notes.classList.toggle('alternate',state.mode!=='notes');
  notes.replaceChildren(...state.notes.map(value=>{
    const button=document.createElement('button');
    button.type='button';
    button.className='button';
    button.textContent=label(value);
    button.dataset.value=String(value);
    button.disabled=true;
    button.onclick=()=>answer(value);
    return button;
  }));
  renderProgress();
}
async function playTone(reference=false){
  try{
    context ||= new AudioContext();
    await context.resume();
    for(const osc of oscillators){try{osc.stop();}catch{}}
    oscillators=[];
    const answer=state.answers[state.index];
    const tones=reference?[69]:state.mode==='interval'?[60,60+answer]:state.mode==='chord'?[60,60+answer,67]:[answer];
    tones.forEach((note,index)=>{
      const osc=context.createOscillator(),gain=context.createGain();
      const start=context.currentTime+(state.mode==='interval'&&!reference?index*.48:0)+.02;
      osc.type=reference?'sine':state.wave;
      osc.frequency.value=440*2**((note-69)/12);
      const volume=.16/(state.mode==='chord'?3:1);
      gain.gain.setValueAtTime(0,start);
      gain.gain.linearRampToValueAtTime(volume,start+.035);
      gain.gain.exponentialRampToValueAtTime(.0001,start+.44);
      osc.connect(gain).connect(context.destination);
      osc.start(start);osc.stop(start+.46);oscillators.push(osc);
    });
    if(!reference&&!state.answered){
      state.heard=true;
      $('#game-result').textContent='Выберите ответ.';
      $('#notes').querySelectorAll('button').forEach(button=>{button.disabled=false;});
    }
  }catch{$('#game-result').textContent='Браузер не смог воспроизвести звук.';}
}
function complete(){
  const today=dayNumber(),qualified=state.score>=4;
  const eligible=state.daily&&state.day===today&&progress.attempt!==today;
  if(eligible){
    const series=qualified?(progress.last===today-1?progress.series+1:1):0;
    progress={attempt:today,last:qualified?today:progress.last,series,best:Math.max(progress.best,series)};
    storage.save('note-progress',progress);
  }
  $('#game-result').textContent='Ваш результат: '+state.score+' из 5.'+
    (eligible&&qualified?' День добавлен в серию.':'')+
    (eligible&&!qualified?' Завтра будет новое задание. Сегодня можно потренироваться.':'');
  $('#streak').textContent='Серия: '+(progress.last>=dayNumber()-1?progress.series:0);
  $('#hear').disabled=true;
  $('#practice').hidden=false;
  renderRewards();
  $('#practice').focus();
}
function answer(value){
  if(!state.heard||state.answered)return;
  state.answered=true;
  const correct=state.answers[state.index];
  if(value===correct)state.score++;
  state.results[state.index]=value===correct?'correct':'incorrect';
  renderProgress();
  $('#notes').querySelectorAll('button').forEach(button=>{
    button.disabled=true;
    const choice=Number(button.dataset.value);
    if(choice===correct)button.classList.add('correct');
    else if(choice===value)button.classList.add('incorrect');
  });
  if(state.index===4){complete();return;}
  $('#game-result').textContent=value===correct?'Верно.':'Правильный ответ — '+label(correct)+'.';
  $('#next-note').hidden=false;
  $('#next-note').focus();
}
function reward(text,mode){
  const button=document.createElement('button');button.type='button';button.className='button';
  button.textContent=text;button.onclick=()=>{start(mode);$('#hear').focus();};return button;
}
function renderRewards(){
  const rewards=$('#rewards');
  rewards.replaceChildren();
  const choices=[
    {title:'Новый тембр',description:'Открывается за серию из 3 дней.',days:3,mode:modes.timbre},
    {title:'Две ноты',description:'Открывается за серию из 7 дней.',days:7,mode:modes.pairs}
  ];
  for(const {title,description,days,mode} of choices){
    const card=document.createElement('div');
    card.className='reward-item';
    const heading=document.createElement('strong');
    heading.textContent=title;
    const detail=document.createElement('p');
    const unlocked=progress.best>=days;
    detail.textContent=unlocked?'Тренировка открыта.':description;
    card.append(heading,detail);
    if(unlocked)card.append(reward('Тренироваться',mode));
    rewards.append(card);
  }
}
$('#hear').onclick=()=>playTone();
$('#hint').onclick=()=>playTone(true);
$('#next-note').onclick=()=>{state.index++;state.answered=false;state.heard=false;render();$('#hear').focus();};
$('#practice').onclick=()=>{start(modes.daily);$('#hear').focus();};
start(modes.daily,progress.attempt!==dayNumber());
renderRewards();

let player=storage.read('shop-player',''),order=storage.read('shop-order','');
let checkoutBusy=false;
const paymentStatus=text=>{$('#payment-result').textContent=text;};
const checkout = $('#checkout');
const checkPayment = $('#check-payment');
const resumePayment = $('#resume-payment');
function showOrder(result) {
  const ended = ['canceled', 'refunded'].includes(result.status);
  const paid = result.status === 'paid';
  const resumeURL = result.status === 'pending' ? result.confirmationURL : '';
  if (resumeURL) resumePayment.href = resumeURL;
  else resumePayment.removeAttribute('href');
  resumePayment.hidden = !resumeURL;
  checkout.hidden = paid || result.status === 'pending';
  checkPayment.hidden = ended || paid;
  if (ended) {
    storage.save('shop-order', '');
    order = '';
    const url = new URL(location.href);
    url.searchParams.delete('order');
    history.replaceState(null, '', url);
  }
  $('#lessons').replaceChildren(...(paid ? result.lessons.map(lesson => reward(lesson.title, lesson)) : []));
  const messages = {
    paid: 'Оплата подтверждена. Выберите урок.',
    canceled: 'Оплата отменена. Можно начать заново.',
    refunded: 'Платёж возвращён.',
    pending: 'Оплата ещё ожидает подтверждения.',
    creating: 'Заказ ещё создаётся. Можно повторить отправку с той же почтой.'
  };
  paymentStatus(messages[result.status] || 'Статус заказа уточняется.');
}
async function status(){
  if(!player||!order||checkoutBusy)return;
  checkoutBusy = checkPayment.disabled = true;
  paymentStatus('Проверяем оплату…');
  try{
    showOrder(await service('game/order?id='+encodeURIComponent(order),{headers:{Authorization:'Bearer '+player}}));
  }catch(error){paymentStatus(error.message);}
  finally{checkoutBusy = checkPayment.disabled = false;}
}
async function openShop(){
  try{
    const shop=await service('game/shop');
    if(!shop.enabled)return;
    $('#shop').hidden=false;
    $('#buy').textContent=(shop.test?'Тестовая оплата · ':'Купить за ')+shop.amount+' ₽';
    checkPayment.hidden=!order;
    checkPayment.onclick=status;
    checkout.onsubmit=async event=>{
      event.preventDefault();
      if(checkoutBusy)return;
      checkoutBusy=true;$('#buy').disabled=true;
      paymentStatus('Готовим оплату…');
      try{
        player ||= crypto.randomUUID();order ||= crypto.randomUUID();
        if(!storage.save('shop-player',player)||!storage.save('shop-order',order))throw new Error('Для покупки разрешите сохранение данных сайта в браузере.');
        const result=await service('game/checkout',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+player},
          body:JSON.stringify({id:order,email:new FormData(event.target).get('email')})});
        showOrder(result);
        if(!resumePayment.hidden)location.assign(resumePayment.href);
      }catch(error){
        checkPayment.hidden=!order;
        paymentStatus(error.message);
      }
      finally{checkoutBusy=false;$('#buy').disabled=false;}
    };
    if(order && new URLSearchParams(location.search).get('order')===order) $('#shop').scrollIntoView();
    await status();
  }catch{}
}
openShop();
