import {createClient} from '@supabase/supabase-js';
const url=import.meta.env.VITE_SUPABASE_URL?.trim();
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
export const supabase=url&&key?createClient(url,key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:'pkce'}}):null;
export function cloudClient(){if(!supabase)throw new Error('Не настроено подключение Supabase.');return supabase;}
export function cloudError(error:unknown):Error {
 const e=error as {message?:string;code?:string;status?:number};
 if(e.code==='invalid_credentials'||/Invalid login credentials/i.test(e.message||''))return new Error('Неверная почта или пароль.');
 if(e.code==='email_not_confirmed')return new Error('Подтвердите почту по ссылке из письма, затем войдите снова.');
 if(e.code==='signup_disabled')return new Error('Регистрация пока отключена. Проверьте настройки Supabase.');
 if(e.code==='user_already_exists')return new Error('Аккаунт уже существует. Попробуйте войти.');
 if(e.code==='weak_password')return new Error('Пароль не соответствует требованиям. Используйте более длинный пароль с буквами и цифрами.');
 if(e.code==='email_address_not_authorized'||/Email address not authorized/i.test(e.message||''))return new Error('Отправка писем на этот адрес ещё не настроена. Для регистрации друзей нужен SMTP в Supabase.');
 if(e.status===429)return new Error('Слишком много запросов. Подождите и повторите.');
 if(/Place changed|was deleted/.test(e.message||''))return new Error('Место изменилось или удалено. Закройте форму и обновите данные.');
 if(/Trip access denied|Only trip owner/.test(e.message||''))return new Error('Нет прав на эту поездку или управление участниками.');
 if(/Only author/.test(e.message||''))return new Error('Изменять место может только автор.');
 if(/Original file|PNG thumbnail/.test(e.message||''))return new Error('Не удалось подтвердить загрузку фотографий. Повторите сохранение.');
 if(/Failed to fetch|fetch failed|NetworkError/.test(e.message||''))return new Error('Сервер недоступен. Проверьте интернет и повторите.');
 if(e.code==='42501'||e.status===403)return new Error('Нет доступа к этой записи. Проверьте участие в поездке.');
 return new Error(e.message||'Не удалось связаться с сервером. Проверьте интернет и повторите.');
}
