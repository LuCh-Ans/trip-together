export function cloudError(error: unknown): Error {
  const e = (error || {}) as {message?: string; code?: string; status?: number};
  if (e.code === 'invalid_credentials' || /Invalid login credentials/i.test(e.message || '')) return new Error('Неверная почта или пароль.');
  if (e.code === 'email_not_confirmed') return new Error('Подтвердите почту по ссылке из письма, затем войдите снова.');
  if (e.code === 'invalid_auth_return') return new Error('Ссылка недействительна или истекла. Запросите новое письмо и откройте его в том же браузере.');
  if (e.code === 'signup_disabled') return new Error('Регистрация временно недоступна.');
  if (e.code === 'weak_password') return new Error('Выберите более надёжный пароль: не менее 12 символов.');
  if (e.code === 'same_password') return new Error('Новый пароль должен отличаться от прежнего.');
  if (e.code === 'user_already_exists') return new Error('Проверьте почту. Если аккаунт уже создан, используйте вход или восстановление пароля.');
  if (e.status === 429 || /^over_.*rate_limit$/.test(e.code || '')) return new Error('Слишком много запросов. Подождите и повторите.');
  if (/Place changed|was deleted/.test(e.message || '')) return new Error('Место изменилось или удалено. Закройте форму и обновите данные.');
  if (/Trip access denied|Only trip owner/.test(e.message || '')) return new Error('Нет прав на эту поездку или управление участниками.');
  if (/Only author/.test(e.message || '')) return new Error('Изменять место может только автор.');
  if (/Original file|PNG thumbnail/.test(e.message || '')) return new Error('Не удалось подтвердить загрузку фотографий. Повторите сохранение.');
  if (/quota exceeded/i.test(e.message || '')) return new Error('Достигнут лимит хранения или записей. Удалите ненужные данные и повторите.');
  if (/Failed to fetch|fetch failed|NetworkError/.test(e.message || '')) return new Error('Сервер недоступен. Проверьте интернет и повторите.');
  if (e.code === '42501' || e.status === 403) return new Error('Нет доступа к этой записи. Проверьте участие в поездке.');
  return new Error('Не удалось выполнить запрос. Повторите позже.');
}
