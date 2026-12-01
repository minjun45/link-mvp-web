import React, { useContext, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useApp } from './src/services/useApp';
import { lastOrderForStore } from './src/core/flow';
import { DEMO_DISCOVERY_MS } from './src/services/discovery';
import {
  Button,
  Card,
  T,
  ThemeContext,
  fontFamily,
  light,
  styles as st,
} from './src/ui/kit';
import { titles, topLabels } from './src/ui/content';
import {
  CartBar,
  ChoiceInput,
  Icon,
  InfoRow,
  NavigationRow,
  OptionRow,
  Photo,
  Stepper,
} from './src/ui/figma';
import { KAKAO_TEST_PROVIDER, type Group, type PricedLine, type Product, type Quote, type Settings } from './src/core/types';
import { recentOrderProducts, fromOrder, key, money, quote, unit, unitFor, paymentMatchesRequest } from './src/core/domain';
import * as Device from './src/native/browserDevice';
import { paymentChannel } from './src/native/paymentChannel';
import { canOpenKakaoPayment } from './src/services/checkout';
import { useAppDialog } from './src/ui/dialog';
import { staffHelpText } from './src/ui/staffHelp';

type ActionButton = {
  label: string;
  run: () => void;
  disabled?: boolean;
  neutral?: boolean;
  /** Read by screen readers after the button name. */
  hint?: string;
};
function menuSearchKey(text: string) {
  return text.replace(/\s+/g, '').replace(/라떼/g, '라테');
}
// 을 after a final consonant ("옵션을"), 를 after a vowel ("온도를", "크기를").
function objectParticle(word: string) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code < 11172 && code % 28 !== 0 ? '을' : '를';
}

// Remount on each edit so only a result that stays current for 500 ms is read.
function TypedSearchNotice({ message }: { message: string }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 500);
    return () => window.clearTimeout(timer);
  }, []);
  return ready ? message : null;
}

export default function App() {
  const app = useApp();
  const { s, dispatch: d } = app;
  const { width, height, fontScale } = useWindowDimensions();
  const theme = {
    ...light,
    ...(s.settings.dark
      ? {
          bg: '#121416',
          card: '#222629',
          text: '#FFFFFF',
          muted: '#C5C9CE',
          line: '#72777D',
          selected: '#51481B',
          danger: '#FFADB3',
        }
      : {}),
    ...(s.settings.contrast
      ? {
          line: s.settings.dark ? '#FFFFFF' : '#111111',
          muted: s.settings.dark ? '#FFFFFF' : '#111111',
        }
      : {}),
    // 큰 글씨 is 150% of the default size (2nd QA: the old 111% was hardly
    // noticeable).
    scale: s.settings.large ? 1.35 : 0.9,
    contrast: s.settings.contrast,
    // About 300px of layout width per default text size: phones at 150%+
    // zoom, and phones with 큰 글씨. Text squeezed between icons there broke
    // after every letter or two.
    compact: width < 300 * (s.settings.large ? 1.5 : 1) * fontScale,
  };
  const { alert, helpCard, dialog } = useAppDialog(theme);
  const entryScreen = ['START', 'BLE_GUIDE', 'V5-01', 'V5-01e', 'V5-02', 'V5-02e', 'V5-02s', 'V5-03', 'V5-04'].includes(s.flow);
  const screenKey = `${s.flow}:${s.revision}`;
  const kakaoPaymentScreen = ['PAYMENT_EXTERNAL', 'P02-V'].includes(s.flow) &&
    (s.payment?.provider === KAKAO_TEST_PROVIDER ||
      (s.payment?.connection ?? s.request?.connection)?.mode === KAKAO_TEST_PROVIDER);
  const kakaoChannel = kakaoPaymentScreen ? paymentChannel(globalThis.navigator) : 'pc';
  const checkedKakaoPayment = app.kakaoCheckStatus === 'checked';
  const checkingKakaoRecovery = app.kakaoCheckStatus === 'checking' ||
    (app.kakaoCheckStatus === 'idle' && !!s.payment?.id && globalThis.navigator?.onLine !== false);
  const canReturnKakaoCart = s.payment?.cartReturnAvailable === true && !s.recoveryRequired && !s.error;
  const canContinueKakao = canOpenKakaoPayment(s, kakaoChannel);
  const confirmedKakaoUnpaid = checkedKakaoPayment && !s.error &&
    (s.payment?.state === 'ready' || canReturnKakaoCart);
  const kakaoRecoveryTitle = checkingKakaoRecovery ? '결제 결과를 확인하고 있어요' :
    confirmedKakaoUnpaid ? '아직 결제하지 않았어요' : '아직 결제 결과를 확인하지 못했어요';
  function kakaoPaymentMessage() {
    if (app.kakaoCheckStatus === 'checking') return '결제 결과를 확인하고 있어요.';
    if (app.kakaoCheckStatus === 'unavailable')
      return '결제 결과를 확인하지 못했어요. 연결을 확인하고 다시 시도해 주세요.';
    if (s.error) return s.error;
    if (s.payment?.state !== 'ready') return checkedKakaoPayment
      ? '결제 결과를 확인했지만 아직 확정되지 않았어요. 새로 결제하지 말아 주세요.'
      : '아직 결제 결과가 확정되지 않았어요. 새로 결제하지 말아 주세요.';
    if (s.payment.checkoutAvailable?.[kakaoChannel] === false) return checkedKakaoPayment
      ? '결제 상태를 확인했어요. 아직 이 기기에서 카카오페이 결제창을 열 수 없어요.'
      : '이 기기에서 카카오페이 결제창을 열 수 없어요. 결제 결과를 확인해 주세요.';
    if (checkedKakaoPayment) return '결제 상태를 확인했어요. 기존 결제를 이어갈 수 있어요.';
    return kakaoChannel === 'mobile'
      ? '카카오톡에서 결제를 진행해 주세요.'
      : '카카오페이 결제창에서 결제를 진행해 주세요.';
  }
  const kakaoStatus = kakaoPaymentScreen && (
    <>
      <div role="status"><T>{kakaoPaymentMessage()}</T></div>
      {s.storageNotice && <div role="alert"><T>{s.storageNotice}</T></div>}
    </>
  );
  const [typingScreen, setTypingScreen] = useState('');
  const composingInput = useRef<EventTarget | null>(null);
  const pendingResultFocus = useRef<AbortController | null>(null);
  useEffect(() => () => {
    pendingResultFocus.current?.abort();
    composingInput.current = null;
  }, [screenKey]);
  const heading = useRef<HTMLHeadingElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const moreMenuFocus = useRef<number | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [titleScrolled, setTitleScrolled] = useState(false);
  // The menu group at the top of the list, highlighted in the category bar.
  const [currentGroup, setCurrentGroup] = useState(0);
  // The group the user jumped to, kept highlighted until they scroll away
  // (the last group may not reach the top of a tall screen).
  const jumped = useRef<{ index: number; top: number } | null>(null);
  useEffect(() => {
    const viewport = scroll.current;
    const surface = content.current;
    if (!viewport || !surface) return;
    const measure = () => {
      setHasMore(viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight > 2);
      const rect = heading.current?.getBoundingClientRect();
      setTitleScrolled(!!rect && rect.bottom <= viewport.getBoundingClientRect().top);
      const tabs = surface.querySelector('.category-tabs');
      const groups = [...surface.querySelectorAll<HTMLElement>('[data-group]')];
      if (!tabs || !groups.length) return;
      if (jumped.current && Math.abs(viewport.scrollTop - jumped.current.top) < 2) {
        setCurrentGroup(jumped.current.index);
        return;
      }
      jumped.current = null;
      const line = tabs.getBoundingClientRect().bottom + 8;
      const atTop = groups.filter(g => g.getBoundingClientRect().top <= line);
      // At the very end the last group may never reach the top: mark it then.
      const atEnd = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight <= 2;
      const current = atEnd ? groups[groups.length - 1] : atTop.pop() || groups[0];
      setCurrentGroup(Number(current.dataset.group));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(surface);
    viewport.addEventListener('scroll', measure, { passive: true });
    return () => {
      viewport.removeEventListener('scroll', measure);
      observer.disconnect();
    };
  }, [s.flow, s.revision]);
  const store = s.stores.find(
    x => x.id === (s.flow === 'V5-03' ? s.selectedStoreId : s.storeId),
  );
  const categories = [...new Set(s.products.map(p => p.category))];
  const wizardGroup = s.products.find(p => p.id === s.productId)?.options[
    s.step
  ];
  const cartCount = s.cart.reduce((n, l) => n + l.quantity, 0);
  const cartUnit = unit(s.products, s.cart.map(l => l.productId));
  const product = s.products.find(x => x.id === s.productId);
  const groupName = wizardGroup?.name || '옵션';
  const title =
    kakaoPaymentScreen && s.flow === 'PAYMENT_EXTERNAL' ? '카카오페이로 결제해 주세요'
      : kakaoPaymentScreen && s.flow === 'P02-V' && !s.recoveryRequired ? kakaoRecoveryTitle
      : s.flow === 'V5-11' && s.orderStatusChecked && s.order?.status === 'ready'
      ? titles['V5-12']
      : s.flow === 'V5-M3'
      ? `${groupName}${objectParticle(groupName)} 골라 주세요`
      : s.flow === 'V5-02'
      ? `매장 ${s.found.length}곳을 찾았어요`
      : s.flow === 'V5-05' && store
      ? store.name
      : ['V5-06', 'V5-08e', 'V5-05c'].includes(s.flow)
      ? s.products.find(p => p.id === s.productId)?.name || titles[s.flow]
      : s.flow === 'V5-08' ? '장바구니'
      : titles[s.flow];
  const selectedTotal = product
    ? (product.price +
        product.options.reduce(
          (n, g) =>
            n + (g.choices.find(c => c.id === s.selected[g.id])?.price || 0),
          0,
        )) *
      s.quantity
    : 0;
  let cartQuote: Quote | undefined;
  let cartError = '';
  try {
    if (s.cart.length)
      cartQuote = quote(
        s.stores.find(x => x.id === s.storeId),
        s.products,
        s.cart,
      );
  } catch (e) {
    cartError = e instanceof Error ? e.message : '';
  }
  const help = (event: React.MouseEvent<HTMLButtonElement>) => helpCard(staffHelpText(s, cartQuote), event.currentTarget);
  const nav = (flow: typeof s.flow) => d({ type: 'NAV', flow });
  const menu = () => nav(s.products.length > 20 ? 'V5-M1' : 'V5-05');
  const checkout = (reorder = false) =>
    d({ type: 'CHECKOUT', key: key(), reorder });
  const discover = () => s.discovery === 'demo'
    ? app.discover(true)
    : nav('BLE_GUIDE');
  const add = () => d({ type: 'ADD', id: key() });
  // Moves focus to something that is not normally focusable (a heading, a
  // line of text), so a screen reader reads it next. Focusable only while it
  // holds focus, so it never stays behind as an extra stop.
  const focusOnce = (el: HTMLElement | null | undefined, preventScroll = false) => {
    if (!el) return;
    el.tabIndex = -1;
    el.addEventListener('blur', () => el.removeAttribute('tabindex'), { once: true });
    el.focus({ preventScroll });
  };
  // Deleting a cart line removes its 삭제 button, which held focus. Focus
  // goes to the message above the list instead ("아메리카노 1잔을
  // 삭제했어요. 장바구니에 1종류 남았어요."), so it is read right away and the
  // next swipe continues with the list.
  const focusCartMessage = useRef(false);
  const removeLine = (id: string) => {
    focusCartMessage.current = true;
    d({ type: 'REMOVE', id });
  };
  useEffect(() => {
    if (!focusCartMessage.current) return;
    focusCartMessage.current = false;
    focusOnce(document.getElementById('cart-message'));
  });
  // The category bar of a grouped menu jumps to a group, every time it is
  // pressed. Focus goes to the group's heading, so a screen reader continues
  // reading from there instead of from the bar.
  const jumpToGroup = (index: number) => {
    const section = document.querySelector<HTMLElement>(`[data-group="${index}"]`);
    if (!section) return;
    section.scrollIntoView({ block: 'start' });
    jumped.current = { index, top: scroll.current?.scrollTop ?? 0 };
    setCurrentGroup(index);
    focusOnce(section.querySelector('h2'), true);
  };
  // On submission, focus the result text so the screen reader announces it once.
  useEffect(() => {
    if (s.spokenQuery) focusOnce(scroll.current?.querySelector('#search-results'));
  }, [s.spokenQuery, s.query]);
  // After the keyboard's 검색 key, close the
  // keyboard and move to the results heading ("검색 결과 · 2개") or the "no
  // results" line. A status message here was held back while typing and then
  // cut off when VoiceOver read the search field again.
  // With the keyboard open, wait until it has finished closing: on iPhone,
  // VoiceOver goes back to the search field at that moment, which undid a
  // move made earlier. The visible area stops resizing once it is closed.
  const showKeyboardResults = () => {
    pendingResultFocus.current?.abort();
    const frame = scroll.current;
    (document.activeElement as HTMLElement | null)?.blur();
    const viewport = window.visualViewport;
    const controller = new AbortController();
    pendingResultFocus.current = controller;
    const cancel = () => controller.abort();
    const options = { capture: true, signal: controller.signal };
    let timer = 0;
    controller.signal.addEventListener('abort', () => {
      window.clearTimeout(timer);
      pendingResultFocus.current = null;
    }, { once: true });
    const go = () => {
      cancel();
      if (frame?.isConnected && document.activeElement === document.body)
        focusOnce(frame.querySelector('#search-results'));
    };
    const settle = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(go, 200);
    };
    // A new interaction takes precedence even when it leaves focus on the body.
    for (const event of ['keydown', 'pointerdown', 'click', 'focusin'])
      document.addEventListener(event, cancel, options);
    window.addEventListener('blur', cancel, { signal: controller.signal });
    viewport?.addEventListener('resize', settle, { signal: controller.signal });
    timer = window.setTimeout(go, 800); // no resize seen (keyboard already closed)
  };

  useEffect(() => {
    const from = moreMenuFocus.current;
    moreMenuFocus.current = null;
    if (from === null || s.flow !== 'V5-05' && s.flow !== 'V5-M1') return;
    const rows = Array.from(scroll.current?.querySelectorAll<HTMLButtonElement>('.menu-items > button') ?? []);
    const next = rows.slice(from).find(row => !row.disabled);
    if (next) next.focus();
    else focusOnce(scroll.current?.querySelector('.menu-group h2'));
  }, [s.flow, s.menuLimit]);
  useEffect(() => {
    if ((s.flow === 'V5-01' && s.discovery === 'ble') || s.flow === 'V5-05c') return;

    scroll.current?.scrollTo({ top: 0 });
    // Entry and discovery use the persistent status region. In the order
    // flow, focus the new title once the activation that opened it has ended.
    if (entryScreen || s.flow === 'BOOT' || s.flow === 'V5-09') return;
    if (s.error) return; // Let the alert finish without a competing focus change.
    const timer = window.setTimeout(() => {
      if (document.activeElement !== document.body || document.querySelector('dialog[open]')) return;
      focusOnce(heading.current, true);
    }, 80);
    return () => window.clearTimeout(timer);
  }, [s.flow, s.revision]);
  useEffect(() => {
    if (s.error === 'CHANGE_STORE')
      alert(
        '다른 매장으로 바꿀까요?',
        '기존 매장에서 담은 메뉴가 비워져요.',
        [
          { text: '유지하기', onPress: () => d({ type: 'CLEAR_ERROR' }) },
          {
            text: '비우고 매장 바꾸기',
            onPress: () => d({ type: 'CONFIRM_STORE', clear: true }),
          },
        ],
        () => d({ type: 'CLEAR_ERROR' }),
      );
  }, [s.error]);
  const search = (placeholder: string, label = placeholder) => (
    <View
      style={[
        st.input,
        st.row,
        {
          backgroundColor: theme.card,
          borderColor: theme.text,
          paddingLeft: entryScreen ? 16 : 8,
          paddingRight: 8,
          paddingVertical: 6,
          borderWidth: 2,
        },
      ]}
    >
      <Icon name="search" size={26} color={theme.text} />
      <div
        style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}
        onCompositionStart={event => {
          pendingResultFocus.current?.abort();
          composingInput.current = event.target;
          setTypingScreen('');
        }}
        onCompositionEnd={event => {
          composingInput.current = null;
          if (document.activeElement === event.target) setTypingScreen(screenKey);
        }}
        onInput={event => {
          const composing = (event.nativeEvent as InputEvent).isComposing || composingInput.current === event.target;
          setTypingScreen(composing ? '' : screenKey);
        }}
        onBlur={() => {
          composingInput.current = null;
          setTypingScreen('');
        }}
      >
        {/* The name says what the field is for; the native placeholder gives
            an example, which screen readers read as the field's hint. */}
        <TextInput
          value={s.query}
          onChangeText={value => {
            app.cancelVoiceSearch();
            pendingResultFocus.current?.abort();
            d({ type: 'QUERY', value });
          }}
          accessibilityLabel={label}
          placeholder={placeholder}
          placeholderTextColor={theme.muted}
          style={{
            minWidth: 0,
            color: theme.text,
            fontFamily,
            fontSize: 19 * theme.scale,
            padding: 0,
            minHeight: 48,
          }}
          returnKeyType="search"
          onSubmitEditing={() => {
            setTypingScreen('');
            if (s.query.trim()) showKeyboardResults();
          }}
        />
      </div>
      <button type="button" className="app-button voice-button" onClick={() => {
        pendingResultFocus.current?.abort();
        setTypingScreen('');
        if (app.listening) app.cancelVoiceSearch();
        else void app.voiceSearch();
      }}>
        <Icon name="mic" size={20} color="#191919" />
        <T
          style={{
            color: '#191919',
            fontSize: 16 * theme.scale,
            fontWeight: '700',
          }}
        >
          {app.listening ? '음성 검색 취소' : '말하기'}
        </T>
      </button>
    </View>
  );
  const subtitle = (text: string) => (
    <T
      style={{
        color: theme.muted,
        fontSize: 21 * theme.scale,
        lineHeight: 29.4 * theme.scale,
      }}
    >
      {text}
    </T>
  );
  // Section titles inside a screen are <h2>, under the screen's <h1>, so
  // screen reader users can jump between sections ("최근 주문 메뉴", "수량" …).
  const sectionLabel = (text: string, id?: string) => (
    <h2 id={id} className="section-heading" style={{ fontSize: 20 * theme.scale }}>{text}</h2>
  );
  const options = (groups: Group[]) => (
    <View style={st.stack}>
      {groups.map(g => (
        <View key={g.id} style={st.stack}>
          {sectionLabel(
            `${g.name} · ${g.required ? '필수' : '선택'}`,
            `group-${g.id}`,
          )}
          {s.missingGroup === g.id && (
            <T nativeID={`group-${g.id}-error`} style={{ color: theme.danger }}>
              먼저 선택해 주세요.
            </T>
          )}
          {/* Named by the heading above, so the name is not written twice. */}
          <View
            style={st.stack}
            accessibilityRole="radiogroup"
            aria-labelledby={`group-${g.id}`}
            aria-describedby={s.missingGroup === g.id ? `group-${g.id}-error` : undefined}
          >
          {g.choices.map(c => {
            const temperature =
              g.id === 'temperature' && (c.id === 'ice' || c.id === 'hot');
            return (
              <OptionRow
                key={c.id}
                name={`option-${g.id}`}
                label={temperature ? c.id.toUpperCase() : c.name}
                detail={temperature ? c.name : `+${money(c.price)}`}
                selected={s.selected[g.id] === c.id}
                onPress={() => d({ type: 'OPTION', id: g.id, value: c.id })}
              />
            );
          })}
          </View>
        </View>
      ))}
    </View>
  );
  const productUnit = unitFor(product?.category);
  const quantity = (
    <View style={st.stack}>
      {sectionLabel('수량')}
      <Stepper
        quantity={s.quantity}
        unit={productUnit}
        onChange={value => d({ type: 'QUANTITY', value })}
      />
    </View>
  );
  const productHeading = ['V5-06', 'V5-08e', 'V5-05c'].includes(s.flow);
  const productSummary = product && (
    <>
      {!productHeading && <><Photo large /><T kind="title">{product.name}</T></>}
      <T style={{ fontSize: 20 * theme.scale, fontWeight: '700' }}>
        기본 {money(product.price)}
      </T>
      {subtitle(product.description)}
    </>
  );
  const selectionSummary = product && (
    <Card>
      <T kind="section">
        {product.name} {s.quantity}
        {productUnit}
      </T>
      <T>
        {product.options
          .map(
            g =>
              `${g.name} ${
                g.choices.find(c => c.id === s.selected[g.id])?.name ||
                '선택 전'
              }`,
          )
          .join(', ')}
      </T>
      <T kind="section">
        {money(
          (product.price +
            product.options.reduce(
              (n, g) =>
                n +
                (g.choices.find(c => c.id === s.selected[g.id])?.price || 0),
              0,
            )) *
            s.quantity,
        )}
      </T>
    </Card>
  );
  const voicePrefix = s.spokenQuery ? `‘${s.query}’ ` : '';
  let searchStatus = '';
  let typedResultMessage = '';
  let body: React.ReactNode;
  let primary: ActionButton | undefined;
  let secondary: ActionButton[] = [];
  switch (s.flow) {
    case 'BOOT':
      body = <ActivityIndicator size="large" />;
      break;
    case 'START':
      if (s.recoveryRequired || s.request || s.payment) {
        body = subtitle('진행 중인 결제 결과를 먼저 확인해 주세요.');
        primary = { label: '기존 결제 확인하기', run: () => nav('P02-V') };
        break;
      }
      if (s.order) {
        body = subtitle('아직 픽업하지 않은 주문이 있어요.');
        primary = { label: '진행 중인 주문 보기', run: () => d({ type: 'OPEN_ORDER' }) };
        break;
      }
      body = (
        <>
          {subtitle('실제 매장을 찾거나 데모로 먼저 체험해 보세요.')}
          {/* The card repeats the two button names. Screen readers skip it and
              read each description on its button instead, so a TalkBack user
              does not stop on text that only looks like a button. */}
          <div aria-hidden="true">
            <Card compact>
              <InfoRow icon="store" label="실제 매장 찾기" value="블루투스로 주변 매장을 찾아요" />
              <InfoRow icon="cup" label="데모 매장으로 진행하기" value="실제 결제 없이 주문을 체험해요" />
            </Card>
          </div>
          {!s.discoveryReady && !s.error && <T kind="small">매장 정보를 확인하고 있어요.</T>}
          {!!s.error && <Button label="매장 정보 다시 불러오기" onPress={() => nav('START')} />}
        </>
      );
      primary = {
        label: '실제 매장 찾기',
        hint: '블루투스로 주변 매장을 찾아요',
        run: () => nav('BLE_GUIDE'),
        disabled: !s.discoveryReady,
      };
      secondary = [{
        label: '데모 매장으로 진행하기',
        hint: '실제 결제 없이 주문을 체험해요',
        run: () => app.discover(true),
      }];
      break;
    case 'BLE_GUIDE':
      body = (
        <>
          {subtitle('목록에서 매장 기기(예: LINK-KAIST)를 고른 뒤, 아래 ‘페어링’ 버튼을 눌러 주세요.')}
          {subtitle('‘선택됨’은 읽히지 않지만, 연결되면 고른 매장을 바로 알려 드려요.')}
        </>
      );
      primary = {
        label: '기기 선택 창 열기',
        run: () => app.discover(false),
      };
      secondary = [{ label: '매장 이름으로 찾기', run: () => nav('V5-02s') }];
      break;
    case 'V5-O1':
      body = (
        <>
          {subtitle('처음 한 번만, 1분이면 돼요.')}
          {sectionLabel('배울 것 3가지')}
          <Card compact>
            <InfoRow
              icon="store"
              label="1 · 화면 구조"
              value="어디를 누르면 되는지"
            />
            <InfoRow
              icon="speaker"
              label="2 · 진동과 소리"
              value="신호 4가지 미리 듣기"
            />
            <InfoRow icon="bag" label="3 · 연습" value="버튼 한 번 눌러 보기" />
          </Card>
        </>
      );
      primary = {
        label: '사용법 듣기 · 약 1분',
        run: () => d({ type: 'ONBOARD_NEXT' }),
      };
      secondary = [
        { label: '건너뛰기', run: () => d({ type: 'ONBOARD_SKIP' }) },
      ];
      break;
    case 'V5-O2':
      body = (
        <>
          {subtitle('모든 화면은 같은 세 구역으로 되어 있어요.')}
          {sectionLabel('화면은 늘 세 구역')}
          <Card compact>
            <InfoRow
              icon="store"
              label="화면 제목"
              value="지금 무슨 화면인지"
            />
            <InfoRow
              icon="cup"
              label="화면 내용"
              value="매장 정보 · 메뉴 · 선택지"
            />
            <InfoRow
              icon="bag"
              label="주요 버튼"
              value="다음 단계로 가기"
            />
            <InfoRow
              icon="staff"
              label="직원 도움"
              value="접근성 설정에서 ‘직원에게 보여주기’를 켜면 사용할 수 있어요"
            />
          </Card>
        </>
      );
      primary = {
        label: '다음 · 진동과 소리',
        run: () => d({ type: 'ONBOARD_NEXT' }),
      };
      break;
    case 'V5-O3':
      body = (
        <>
          {subtitle('신호 4가지를 눌러서 직접 느껴 보세요.')}
          {sectionLabel('신호 4가지 · 눌러서 들어보기')}
          {[
            ['found', '매장을 찾았어요', '찾았을 때 울리는 신호'],
            ['selected', '선택했어요', '메뉴와 옵션 선택 신호'],
            ['success', '결제가 끝났어요', '완료 진동과 소리'],
            ['found', '음료가 준비됐어요', '앱에서 준비 완료 안내'],
          ].map(([kind, label, description]) => (
            <NavigationRow
              key={label}
              icon="speaker"
              title={label}
              description={description}
              tag="들어보기"
              onPress={() => {
                Device.signal(kind);
                app.speak(label);
              }}
            />
          ))}
        </>
      );
      primary = {
        label: '다음 · 연습해 보기',
        run: () => d({ type: 'ONBOARD_NEXT' }),
      };
      break;
    case 'V5-O4':
      body = (
        <>
          {subtitle('‘연습 · 여기를 눌러 보기’ 버튼을 눌러 보세요.')}
          {sectionLabel('연습이 끝나면')}
          <Card compact>
            <InfoRow icon="bag" label="성공하면" value="가벼운 진동과 안내" />
            <InfoRow
              icon="staff"
              label="나중에 또 배우려면"
              value="접근성 설정 › 사용법 다시 듣기"
            />
          </Card>
        </>
      );
      primary = {
        label: '연습 · 여기를 눌러 보기',
        run: () => {
          Device.signal('selected');
          app.speak('잘하셨어요');
          d({ type: 'ONBOARD_NEXT' });
        },
      };
      secondary = [
        { label: '건너뛰고 매장 찾기', run: () => d({ type: 'ONBOARD_NEXT' }) },
      ];
      break;
    case 'V5-01':
      if (s.discovery === 'demo')
        searchStatus = `데모에서는 ${DEMO_DISCOVERY_MS / 1000}초 후 매장 검색 결과가 자동으로 표시돼요.`;
      body = (
        <>
          {subtitle(searchStatus || '브라우저 창에서 매장 기기를 선택해 주세요.')}
          <Card compact>
            <InfoRow
              icon="store"
              label={s.discovery === 'demo' ? '매장 검색' : '블루투스'}
              value={s.discovery === 'demo'
                ? '데모 매장 확인 중'
                : '주변 기기 확인 중'}
            />
          </Card>
        </>
      );
      primary = { label: '찾기 멈추기', neutral: true, run: () => nav('V5-02e') };
      break;
    case 'E01':
    case 'E02': {
      const canChoose = Device.canChooseBeacon();
      const findByName = { label: '매장 이름으로 찾기', run: () => nav('V5-02s') };
      body = <Card><T>{s.error}</T></Card>;
      primary = canChoose
        ? { label: '다시 찾기', run: discover }
        : findByName;
      secondary = canChoose ? [findByName] : [];
      break;
    }
    case 'V5-01e':
    case 'E03':
      body = subtitle('매장 입구 가까이 이동한 뒤 다시 찾아 주세요. 주문을 지원하는 매장만 찾을 수 있어요.');
      primary = { label: '다시 찾기', run: discover };
      secondary = [{ label: '매장 이름으로 찾기', run: () => nav('V5-02s') }];
      break;
    case 'V5-02e': {
      body = (
        <>
          {subtitle('다음 방법을 차례로 해 보세요.')}
          <NavigationRow
            icon="radar"
            title="다시 찾기"
            description="입구 쪽으로 몇 걸음 다가간 뒤"
            onPress={discover}
          />
          <NavigationRow
            icon="search"
            title="매장 이름으로 찾기"
            description="참여 매장 전체에서 검색"
            onPress={() => nav('V5-02s')}
          />
          <NavigationRow
            icon="staff"
            title="주변 사람에게 도움 요청"
            description="큰 글씨 도움 카드를 화면에 띄워요"
            onPress={help}
          />
          <Card compact>
            <InfoRow icon="store" label="안내" value="휴대폰 주문을 지원하는 매장만 목록에 나와요" />
          </Card>
        </>
      );
      break;
    }
    case 'E04':
    case 'E05':
      body = (
        <Card>
          <T>{s.error || '연결 상태를 확인해 주세요.'}</T>
          <T>장바구니에 담은 메뉴는 유지돼요.</T>
        </Card>
      );
      primary = {
        label: s.flow === 'E05' ? '다른 매장 찾기' : s.storeId ? '메뉴 다시 불러오기' : '매장 다시 찾기',
        run: () => s.flow === 'E05' ? nav('V5-02s') : s.storeId ? nav('V5-04') : discover(),
      };
      secondary = [{ label: '매장 이름으로 찾기', run: () => nav('V5-02s') }];
      break;
    case 'V5-02':
    case 'V5-02s': {
      const nearby = s.flow === 'V5-02';
      const list = (nearby ? s.found : s.stores).filter(x => x.name.includes(s.query.trim()));
      if (s.query.trim()) typedResultMessage = list.length ? `매장 검색 결과 ${list.length}곳` : '검색 결과가 없어요.';
      body = (
        <>
          {nearby && !s.query.trim() && subtitle(s.message || '매장을 선택해 주세요.')}
          {search('매장 이름 입력', '매장 이름으로 찾기')}
          {s.query.trim()
            ? sectionLabel(`${voicePrefix}검색 결과 · ${list.length}곳`, 'search-results')
            : sectionLabel(nearby ? `찾은 매장 · ${list.length}곳` : `참여 매장 · ${list.length}곳`)}
          {list.slice(0, s.storeLimit).map(x => (
            <NavigationRow
              key={x.id}
              icon="store"
              title={x.name}
              description={x.open ? x.address : '오늘 주문 마감'}
              onPress={() => d({ type: 'SELECT_STORE', id: x.id })}
            />
          ))}
          {!list.length && <T>일치하는 매장이 없어요.</T>}
          {list.length > s.storeLimit && (
            <Button
              label={`다른 매장 ${Math.min(3, list.length - s.storeLimit)}곳 더 보기`}
              onPress={() => d({ type: 'MORE_STORES' })}
            />
          )}
          {!nearby && (
            <Card compact>
              <InfoRow icon="staff" label="휴대폰 주문 미지원" value="찾는 매장이 없다면 직원 도움이나 전화로 주문해 주세요" />
            </Card>
          )}
        </>
      );
      primary = nearby ? {
        label: '찾는 매장이 없어요',
        neutral: true,
        run: () => nav('V5-02e'),
      } : undefined;
      break;
    }
    case 'V5-03':
      primary = store ? { label: '이 매장에서 주문', run: () => d({ type: 'CONFIRM_STORE' }) } : undefined;
      body = store ? (
        <>
          {/* Right under the title, so the chosen beacon is read even if the
              announcement was cut off when focus moved to the title. */}
          {s.discovery === 'ble' && s.found.length === 1 &&
            subtitle(`선택한 기기: ${store.beaconName}`)}
          <Card compact>
            <InfoRow icon="store" label="매장" value={store.name} />
            <InfoRow heading icon="pin" label="주소" value={store.address} />
            <InfoRow heading icon="clock" label="영업" value={store.hours} />
            <InfoRow
              heading
              icon="card"
              label="주문"
              value={store.open ? '지금 휴대폰 주문 가능' : '오늘 주문 마감'}
            />
            <InfoRow
              heading
              icon="clock"
              label="대기"
              value={store.wait ? `앞 주문 ${store.wait.ordersAhead}건 · 약 ${store.wait.minutes}분` : '매장에서 확인해 주세요'}
            />
          </Card>
        </>
      ) : (
        <T>매장을 다시 선택해 주세요.</T>
      );
      secondary = [
        {
          label: '다른 매장 찾기',
          run: discover,
        },
      ];
      break;
    case 'V5-04':
      body = subtitle(`${store?.name || '매장'} · 잠시만 기다려 주세요.`);
      primary = {
        label: '매장 다시 고르기',
        neutral: true,
        run: () => nav(s.found.length > 1 ? 'V5-02' : 'V5-02s'),
      };
      break;
    case 'V5-R1': {
      const last = lastOrderForStore(s);
      let current: Quote | undefined;
      if (last) {
        try {
          current = quote(store, s.products, fromOrder(last));
        } catch {
          /* The menu action below remains available. */
        }
      }
      body = last ? (
        <>
          {subtitle('이 매장에서 주문한 기록이 있어요.')}
          {sectionLabel('지난 주문')}
          <Card compact>
            {last.snapshot.items.map((line, i) => (
              <InfoRow
                key={i}
                icon="cup"
                label={line.name}
                value={`${line.labels.join(' · ')} · ${line.quantity}${unit(
                  s.products,
                  [line.productId],
                )}`}
              />
            ))}
            <InfoRow
              icon="card"
              label="현재 결제 금액"
              value={
                current ? money(current.total) : '메뉴를 다시 확인해 주세요.'
              }
            />
            {current && last.snapshot.total !== current.total && (
              <T kind="small">
                지난 결제 금액은 {money(last.snapshot.total)}이었어요.
              </T>
            )}
            <InfoRow
              icon="store"
              label="재고"
              value={
                current
                  ? '지금 모두 주문 가능'
                  : '지난 주문 그대로 주문할 수 없어요.'
              }
            />
          </Card>
        </>
      ) : null;
      primary = {
        label: current ? `${money(current.total)} 결제` : '지난 주문 결제',
        disabled: !current,
        run: () => checkout(true),
      };
      secondary = [{ label: '메뉴 직접 고르기', run: menu }];
      break;
    }
    case 'V5-M1':
    case 'V5-05': {
      if (s.flow === 'V5-M1' && !s.query.trim()) {
        body = (
          <>
            {search('메뉴 이름 (예: 라떼)', '메뉴 이름으로 찾기')}
            {sectionLabel(`분류 · ${categories.length}개`)}
            {categories.slice(0, s.categoryLimit).map(c => (
              <NavigationRow
                key={c}
                icon="cup"
                title={c}
                description={`메뉴 ${
                  s.products.filter(p => p.category === c).length
                }개`}
                onPress={() => d({ type: 'CATEGORY', value: c })}
              />
            ))}
            {categories.length > s.categoryLimit && (
              <Button
                label="종류 6개 더 보기"
                onPress={() => d({ type: 'MORE_CATEGORIES' })}
              />
            )}
          </>
        );
        break;
      }
      const query = menuSearchKey(s.query);
      const groupedMenu = !query && categories.length <= 3 && s.products.length <= 20;
      const items = s.products
        .filter(p =>
          query
            ? menuSearchKey(p.name).includes(query)
            : groupedMenu || !s.category || p.category === s.category,
        )
        .sort(
          (a, b) => Number(Boolean(b.popular)) - Number(Boolean(a.popular)),
        );
      if (query) typedResultMessage = items.length ? `메뉴 검색 결과 ${items.length}개` : '검색 결과가 없어요.';
      const last = lastOrderForStore(s);
      const recent = recentOrderProducts(last, s.products);
      const additional = Math.min(5, items.length - s.menuLimit);
      body = (
        <>
          {search('메뉴 이름 (예: 라떼)', '메뉴 이름으로 찾기')}
          {!query && recent.length > 0 && (
            <Foldable key={s.storeId} label={`최근 주문 메뉴 ${recent.length}개`}>
              {recent.map(p => {
                const line = last?.snapshot.items.find(
                  i => i.productId === p.id,
                );
                let price: string | undefined;
                if (line) {
                  try {
                    price = money(quote(store, s.products, [{ ...line, id: p.id, quantity: 1 }]).total);
                  } catch {
                    // Saved options may no longer be offered.
                  }
                }
                return (
                  <NavigationRow
                    key={p.id}
                    photo
                    title={p.name}
                    description={price ? line?.labels.join(' · ') || undefined : '현재 옵션을 다시 확인해 주세요.'}
                    price={price}
                    onPress={() =>
                      d({ type: 'SELECT_PRODUCT', id: p.id, recent: true })
                    }
                  />
                );
              })}
            </Foldable>
          )}
          {!query && categories.length > 0 && <div className="section-divider" />}
          {!query &&
            categories.length > 0 &&
            (categories.length <= 3 ? (
              // All menus in one list: the bar jumps to a group. Otherwise it
              // picks which group the list shows.
              <div className="category-tabs" role={groupedMenu ? 'navigation' : 'radiogroup'} aria-label="메뉴 분류">
                {categories.map((c, i) => {
                  const selected = groupedMenu
                    ? i === currentGroup
                    : c === (s.category || categories[0]);
                  return (
                    <View
                      key={c}
                      style={{
                        flex: 1,
                        minHeight: 48,
                        borderRadius: 999,
                        justifyContent: 'center',
                        backgroundColor: selected ? '#191919' : theme.card,
                        borderWidth: theme.contrast ? 2 : 0,
                        borderColor: theme.line,
                        padding: 8,
                      }}
                    >
                      <T
                        aria-hidden
                        style={{
                          textAlign: 'center',
                          fontWeight: '700',
                          fontSize: 19 * theme.scale,
                          color: selected ? '#FFFFFF' : theme.text,
                        }}
                      >
                        {c}
                      </T>
                      {groupedMenu ? (
                        <button
                          type="button"
                          className="choice-input"
                          aria-label={c}
                          aria-current={selected ? 'location' : undefined}
                          onClick={() => jumpToGroup(i)}
                        />
                      ) : (
                        <ChoiceInput
                          name="menu-category"
                          label={c}
                          selected={selected}
                          onChange={() => d({ type: 'CATEGORY', value: c })}
                        />
                      )}
                    </View>
                  );
                })}
              </div>
            ) : (
              <Button label="메뉴 분류 선택" onPress={() => nav('V5-M1')} />
            ))}
          {(query ? ['검색 결과'] : groupedMenu || !s.category ? categories : [s.category]).map(group => {
            const groupItems = query ? items : items.filter(p => p.category === group);
            const visible = groupedMenu ? groupItems : groupItems.slice(0, s.menuLimit);
            if (!visible.length) return null;
            return (
              <section className="menu-group" key={group} data-group={query ? undefined : categories.indexOf(group)}>
                {query
                  ? sectionLabel(`${voicePrefix}${group} · ${groupItems.length}개`, 'search-results')
                  : sectionLabel(`${group} · ${groupItems.length}개`)}
                <div className="menu-items">
                  {visible.map(p => (
                    <NavigationRow
                      key={p.id}
                      photo
                      title={p.name}
                      description={p.soldOut ? '오늘 준비 수량 소진' : p.description}
                      price={p.soldOut ? undefined : money(p.price)}
                      tag={p.soldOut ? '품절' : undefined}
                      disabled={p.soldOut}
                      onPress={() => d({ type: 'SELECT_PRODUCT', id: p.id })}
                    />
                  ))}
                </div>
              </section>
            );
          })}
          {!items.length && (
            <T nativeID={query ? 'search-results' : undefined}>
              {voicePrefix && `${voicePrefix}검색 결과 · 0개. `}일치하는 메뉴가 없어요. 다른 이름으로 찾아 주세요.
            </T>
          )}
          {!groupedMenu && additional > 0 && (
            <Button
              label={`메뉴 ${additional}개 더 보기`}
              onPress={() => {
                moreMenuFocus.current = scroll.current?.querySelectorAll('.menu-items > button').length ?? 0;
                d({ type: 'MORE_MENU' });
              }}
            />
          )}
        </>
      );
      break;
    }
    case 'V5-05c':
      body = <>
        {productSummary}
        <AddedSheet
          summary={cartQuote?.items[cartQuote.items.length - 1]}
          unit={productUnit}
          total={cartQuote?.total}
          menu={menu}
          cart={() => nav('V5-08')}
        />
      </>;
      break;
    case 'V5-06':
    case 'V5-08e':
      body = (
        <>
          {productSummary}
          {product && options(product.options)}
          {quantity}
          <Card>
            {/* One text block in reading order: "최종 금액 7,000원 1잔당 3,500원
                · 총 2잔". Separate pieces were read with "곱셈" in between. */}
            <T kind="small">
              최종 금액{'\n'}
              <T
                style={{
                  fontSize: 36 * theme.scale,
                  lineHeight: 50.4 * theme.scale,
                  fontWeight: '700',
                }}
              >
                {money(selectedTotal)}
              </T>
              {'\n'}1{productUnit}당 {money(selectedTotal / s.quantity)} · 총{' '}
              {s.quantity}
              {productUnit}
              {product?.options.some(g => g.id === 'temperature') &&
              !s.selected.temperature
                ? '\n온도를 먼저 골라 주세요'
                : ''}
            </T>
          </Card>
        </>
      );
      primary = {
        label: s.editId
          ? `변경 사항 저장 · ${money(selectedTotal)}`
          : `${money(selectedTotal)} 장바구니에 담기`,
        run: add,
      };
      break;
    case 'V5-06s':
      body = (
        <>
          {selectionSummary}
          {quantity}
          <T>기본 옵션 또는 지난 주문의 옵션이에요. 변경할 수 있어요.</T>
        </>
      );
      primary = { label: '이대로 담기', run: add };
      secondary = [
        { label: '옵션 바꾸기', run: () => d({ type: 'EDIT_OPTIONS' }) },
      ];
      break;
    case 'V5-M3':
      body = product && (
        <>
          <T kind="small">
            {product.name} · 옵션 {s.step + 1} / {product.options.length}
          </T>
          {options(product.options.slice(s.step, s.step + 1))}
        </>
      );
      primary = {
        label:
          s.returnReview || s.step === product!.options.length - 1
            ? '선택 내용 확인'
            : '다음 옵션',
        run: () => d({ type: 'STEP_NEXT' }),
      };
      secondary = [
        {
          label: '나머지는 기본값으로',
          run: () => d({ type: 'STEP_REST_DEFAULT' }),
        },
      ];
      break;
    case 'V5-M4':
      body = (
        <>
          {selectionSummary}
          {product?.options.map((g, index) => (
            <Button
              key={g.id}
              label={g.name + ' 바꾸기'}
              onPress={() => d({ type: 'EDIT_STEP', index })}
            />
          ))}
          {quantity}
        </>
      );
      primary = { label: '이대로 담기', run: add };
      break;
    case 'V5-08':
      body = (
        <>
          {store && (
            <Card compact>
              <InfoRow icon="store" label="주문 매장" value={store.name} />
              <InfoRow icon="bag" label="담은 메뉴" value={`${s.cart.length}종류 · 총 ${cartCount}${cartUnit}`} />
            </Card>
          )}
          {!!s.message && <T nativeID="cart-message">{s.message}</T>}
          {!s.cart.length && (
            <Card>
              <T>아직 담은 메뉴가 없어요.</T>
            </Card>
          )}
          {s.cart.map((l, i) => {
            const item = s.products.find(p => p.id === l.productId);
            const available = !!item && !item.soldOut;
            let priced = cartQuote?.items[i];
            if (available && !priced) {
              try {
                priced = quote(store, s.products, [l]).items[0];
              } catch {
                // Show which individual lines need attention.
              }
            }
            return <Card key={l.id}>
              <View style={[st.row, st.wrap, { alignItems: 'flex-start' }]}>
                <View style={[st.grow, { flexBasis: 120 }]}>
                  <T kind="section">
                    {item?.name || '판매가 종료된 메뉴'}
                  </T>
                  <T kind="small">
                    {available
                      ? priced ? priced.labels.join(' · ') : '옵션을 확인해 주세요.'
                      : '지금 주문할 수 없어요. 장바구니에서 삭제해 주세요.'}
                  </T>
                </View>
                {priced && (
                  <T style={{ fontSize: 20 * theme.scale, fontWeight: '700' }}>
                    {money(priced.total)}
                  </T>
                )}
              </View>
              <Stepper
                compact
                quantity={l.quantity}
                unit={unit(s.products, [l.productId])}
                onChange={value =>
                  d({
                    type: 'CART_QUANTITY',
                    id: l.id,
                    delta: value - l.quantity,
                  })
                }
              />
              <View style={[st.row, st.wrap]}>
                <View style={[st.grow, { flexBasis: 110 }]}>
                  <Button
                    appearance="compact"
                    label="옵션 변경"
                    disabled={!available}
                    onPress={() =>
                      d({
                        type: 'SELECT_PRODUCT',
                        id: l.productId,
                        lineId: l.id,
                      })
                    }
                  />
                </View>
                <View style={[st.grow, { flexBasis: 110 }]}>
                  <Button
                    appearance="compact"
                    label="삭제"
                    hint="이 메뉴를 장바구니에서 삭제"
                    onPress={() => removeLine(l.id)}
                  />
                </View>
              </View>
            </Card>;
          })}
          <Button label="+ 메뉴 더 담기" onPress={menu} />
          {cartQuote && (
            <>
              <div className="section-divider" />
              {sectionLabel('결제 정보')}
              <Card compact>
                <InfoRow
                  icon="card"
                  label="결제 금액"
                  value={money(cartQuote.total)}
                />
                <InfoRow
                  icon="card"
                  label="결제 수단"
                  value={
                    s.settings.mode === 'local'
                      ? '테스트 결제'
                      : '연결된 서버에서 확인'
                  }
                />
              </Card>
            </>
          )}
          {!!cartError && <T style={{ color: theme.danger }}>{cartError}</T>}
        </>
      );
      primary = {
        label: cartQuote ? `${money(cartQuote.total)} 결제` : '결제하기',
        run: () => checkout(),
        disabled: !cartQuote,
      };
      break;
    case 'V5-09':
      body = (
        <>
          {subtitle('주문 내용을 마지막으로 확인하고 있어요.')}
          <Card compact>
            <InfoRow
              icon="store"
              label="주문 매장"
              value={store?.name || '확인 중'}
            />
            <InfoRow icon="cup" label="품절 여부" value="확인 중" />
            <InfoRow
              icon="card"
              label="최종 금액"
              value={s.request ? money(s.request.expected.total) : '확인 중'}
            />
          </Card>
        </>
      );
      break;
    case 'PAYMENT_EXTERNAL': {
      const payment = s.payment;
      const kakaoTest = kakaoPaymentScreen;
      const mock = !kakaoTest && !payment?.provider.startsWith('kakao');
      const openPayment = () => {
        try {
          if (!payment?.redirect) throw new Error('결제 창 주소를 확인할 수 없어요.');
          const connection = payment.connection;
          Device.openPayment(payment.redirect, connection && 'serverUrl' in connection
            ? connection.serverUrl : s.settings.serverUrl);
        } catch (e) {
          alert('결제 창 확인', e instanceof Error ? e.message : '결제 창을 열 수 없어요.');
        }
      };
      body = (
        <>
          {kakaoTest && payment && <Receipt value={payment.snapshot} products={s.products} />}
          <Card>
            <T kind="section">{kakaoTest ? '카카오페이 테스트 결제' : mock ? '테스트 결제' : '카카오페이 결제'}</T>
            {kakaoTest ? (
              <>
                <T>실제로 돈이 청구되지 않아요.</T>
                <T>{kakaoChannel === 'mobile'
                  ? '결제하기를 누르면 카카오페이 화면이 열리고 카카오톡으로 이동할 수 있어요. 결제가 끝난 뒤 주문하던 브라우저로 돌아와 주세요.'
                  : '결제하기를 누르면 이 탭에 카카오페이 결제창이 열려요. LINK로 돌아오면 결제 결과를 확인해요.'}</T>
                {kakaoStatus}
              </>
            ) : (
              <>
                <T>{mock ? '실제로 돈이 청구되지 않아요. 아래 버튼으로 결제 결과를 체험해요.'
                  : '새 탭에서 결제를 진행한 뒤 이 화면에서 결과를 확인해 주세요.'}</T>
                <T kind="section">{money(payment?.snapshot.total || 0)}</T>
              </>
            )}
          </Card>
          {mock && (
            <>
              <Button
                label="실패 상황 체험"
                disabled={app.busy}
                onPress={() => app.complete('fail')}
              />
              <Button
                label="시간 초과 체험"
                disabled={app.busy}
                onPress={() => app.complete('timeout')}
              />
            </>
          )}
        </>
      );
      primary = kakaoTest
        ? canContinueKakao
          ? { label: '카카오페이 결제하기', run: app.openKakaoCheckout, disabled: app.busy }
          : undefined
        : mock
        ? {
            label: app.busy ? '결제 처리 중' : '테스트 결제 완료',
            run: () => app.complete('success'),
            disabled: app.busy,
          }
        : { label: '결제 결과 확인', run: () => nav('P02-V') };
      secondary = [
        mock
          ? {
              label: '결제 취소',
              run: () => app.complete('cancel'),
              disabled: app.busy,
            }
          : kakaoTest
          ? canReturnKakaoCart
            ? { label: '장바구니로 돌아가기', run: app.returnKakaoToCart, disabled: app.busy }
            : { label: '결제 결과 확인', run: () => nav('P02-V'), disabled: app.busy }
          : { label: '결제 창 열기', run: openPayment },
      ];
      break;
    }
    case 'P01-E1':
      body = (
        <>
          {s.changed && <Receipt value={s.changed} products={s.products} />}
          <T>변경 내용을 확인한 뒤 장바구니에서 다시 결제해 주세요.</T>
        </>
      );
      primary = {
        label: '변경 내용 확인하고 장바구니로',
        run: () => d({ type: 'ACCEPT_CHANGED' }),
      };
      break;
    case 'P02-C':
    case 'P02-F': {
      const preparationFailed = s.flow === 'P02-F' && s.payment?.failureReason === 'preparation';
      const returnToCart = {
        label: s.order ? '진행 중인 주문 보기' : '장바구니로 돌아가기',
        run: () => d({ type: 'RETRY_PAYMENT' }),
      };
      body = <Card compact>
        <InfoRow icon="card" label="결제 상태"
          value={preparationFailed ? '결제 준비 실패' : s.flow === 'P02-C' ? '결제 취소' : '결제 실패'} />
        <T>{preparationFailed
          ? '카카오페이 결제창을 준비하지 못했어요. 담아 둔 메뉴는 장바구니에 그대로 있어요.'
          : '담아 둔 메뉴는 장바구니에서 확인할 수 있어요.'}</T>
      </Card>;
      if (preparationFailed) {
        primary = returnToCart;
      } else {
        if (!s.order && cartQuote && s.payment?.state === (s.flow === 'P02-C' ? 'cancelled' : 'failed')) {
          primary = { label: `다시 결제하기 · ${money(cartQuote.total)}`, run: () => d({ type: 'RETRY_CHECKOUT', key: key() }) };
        }
        secondary = [returnToCart];
      }
      break;
    }
    case 'P01-E2':
    case 'P02-T':
      body = (
        <Card>
          <T>담아 둔 메뉴는 그대로 있어요. 장바구니에서 다시 확인해 주세요.</T>
        </Card>
      );
      primary = {
        label: s.order ? '진행 중인 주문 보기' : '장바구니로 돌아가기',
        run: () => d({ type: 'RETRY_PAYMENT' }),
      };
      break;
    case 'P02-V':
      if (s.recoveryRequired) {
        body = <Card>
          <T>저장된 결제 또는 주문 정보를 읽을 수 없어요. 새로 결제하기 전에 기존 결제 내역을 확인하고 직원에게 문의해 주세요.</T>
          {s.payment && <Receipt value={s.payment.snapshot} products={s.products} />}
        </Card>;
        if (s.order) primary = { label: '저장된 주문 정보 보기', run: () => nav('V5-11') };
        break;
      }
      if (kakaoPaymentScreen) {
        const cartAction = { label: '장바구니로 돌아가기', run: app.returnKakaoToCart, disabled: app.busy };
        body = (
          <>
            {checkingKakaoRecovery ? <T>잠시만 기다려 주세요.</T> :
              !confirmedKakaoUnpaid ? <T>중복 결제를 막기 위해 결제 결과를 먼저 확인해 주세요.</T> :
              !canContinueKakao && <T>이 기기에서 카카오페이 결제창을 열 수 없어요.</T>}
            {s.storageNotice && <div role="alert"><T>{s.storageNotice}</T></div>}
            {s.payment && <Receipt value={s.payment.snapshot} products={s.products} />}
          </>
        );
        if (checkingKakaoRecovery) break;
        if (confirmedKakaoUnpaid && canContinueKakao) {
          primary = { label: '결제 계속하기', run: app.openKakaoCheckout, disabled: app.busy };
          if (canReturnKakaoCart) secondary = [cartAction];
        } else if (confirmedKakaoUnpaid && canReturnKakaoCart) {
          primary = cartAction;
        } else {
          primary = { label: '결제 결과 다시 확인', run: app.checkKakaoPayment, disabled: app.busy };
        }
        break;
      }

      body = (
        <>
          <Card>
            <T>{app.busy ? '결제 상태를 확인하고 있어요.' :
              s.message || '이전 결제의 결과를 다시 확인해 주세요.'}</T>
            <T>결제 결과가 확인되지 않았다면 새로 결제하지 말고 결과를 다시 확인해 주세요.</T>
          </Card>
          {s.payment && <Receipt value={s.payment.snapshot} products={s.products} />}
        </>
      );
      primary = { label: '결제 결과 다시 확인', run: () => nav('P02-V'), disabled: app.busy };
      if (s.payment?.state === 'ready' && !s.error && !app.busy && paymentMatchesRequest(s.payment, s.request))
        secondary = [{ label: '결제 계속하기', run: () => nav('PAYMENT_EXTERNAL') }];
      break;
    case 'V5-10':
      body = s.order && (
        <>
          {subtitle(
            s.order.demo
              ? '테스트 결제가 완료됐어요.'
              : '매장에 주문을 전달했어요.',
          )}
          <Card compact>
            <InfoRow icon="bag" label="주문번호" value={s.order.number} />
            <InfoRow
              icon="card"
              label="결제 금액"
              value={money(s.order.snapshot.total)}
            />
            <InfoRow
              icon="clock"
              label="준비 상태"
              value={
                s.order.demo
                  ? '데모 · 약 25초 후 준비 완료'
                  : '주문 현황에서 확인할 수 있어요.'
              }
            />
          </Card>
        </>
      );
      primary = {
        label: '주문 현황 보기',
        run: () => d({ type: 'OPEN_ORDER' }),
      };
      break;
    case 'V5-11': {
      const ready = s.orderStatusChecked && s.order?.status === 'ready';
      const currentStep = ready ? 3 : s.order?.status === 'received' ? 1 : 2;
      body = s.order && (
        <>
          {subtitle(`${s.order.snapshot.storeName} · 주문번호`)}
          {!!s.queuedOrders?.length && <T>이 주문을 픽업하면 다른 진행 중 주문을 확인할 수 있어요.</T>}
          <T
            style={{
              fontSize: 60 * theme.scale,
              lineHeight: 84 * theme.scale,
              fontWeight: '700',
            }}
          >
            {s.order.number}
          </T>
          {!s.orderStatusChecked && !s.message && (
            <T>{s.recoveryRequired ? '저장된 주문 정보예요. 현재 준비 상태는 매장에 확인해 주세요.' :
              '주문의 최신 상태를 확인하고 있어요.'}</T>
          )}
          {s.orderStatusChecked && <Card compact>
            {['주문 전달', '접수 완료', '준비 중', '픽업 가능'].map(
              (label, i) => {
                const active = i === currentStep;
                const done = i < currentStep;
                const phase = done ? '완료' : active ? '지금' : '대기';
                return (
                  <View
                    key={label}
                    style={[st.row, { minHeight: 42, paddingVertical: 4 }]}
                  >
                    <View
                      aria-hidden
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: 13,
                        borderWidth: 2,
                        borderColor: theme.text,
                        backgroundColor: active
                          ? '#FEE500'
                          : done
                          ? '#191919'
                          : theme.card,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {done && (
                        <T
                          style={{
                            color: '#FFFFFF',
                            fontSize: 15,
                            fontWeight: '700',
                          }}
                        >
                          ✓
                        </T>
                      )}
                    </View>
                    <T
                      style={{
                        flex: 1,
                        fontSize: 19 * theme.scale,
                        fontWeight: active ? '700' : '500',
                      }}
                    >
                      {label}
                      {/* Read as "주문 전달, 완료"; the visible state on the
                          right is the same word, so it is hidden. */}
                      <span className="visually-hidden">, {phase}</span>
                    </T>
                    <T aria-hidden kind="small" style={{ fontWeight: '700' }}>
                      {phase}
                    </T>
                  </View>
                );
              },
            )}
          </Card>}
          <Card compact>
            <InfoRow
              icon="cup"
              label="주문 상품"
              value={s.order.snapshot.items
                .map(x => [x.name, ...x.labels, `${x.quantity}${unit(s.products, [x.productId])}`].join(' '))
                .join(' · ')}
            />
            <InfoRow
              icon="card"
              label="결제 금액"
              value={money(s.order.snapshot.total)}
            />
          </Card>
          {s.order.demo && <T kind="small">데모 주문의 준비 상태예요.</T>}
        </>
      );
      if (ready) primary = { label: '픽업 정보 보기', run: () => d({ type: 'OPEN_ORDER' }) };
      secondary = [{
        label: '주문 상태 다시 듣기',
        run: () =>
          app.speak(`${title}. 주문번호 ${s.order?.number || ''}.`),
      }];
      break;
    }
    case 'V5-12':
      body = s.order && (
        <>
          {subtitle('픽업대에서 주문번호를 보여주거나 말해 주세요.')}
          <View
            style={{
              backgroundColor: '#191919',
              borderRadius: 20,
              paddingHorizontal: 24,
              paddingVertical: 16,
            }}
          >
            <T kind="small" style={{ color: '#FFFFFF' }}>
              주문번호{'\n'}
              <T
                style={{
                  color: '#FFFFFF',
                  fontSize: 60 * theme.scale,
                  lineHeight: 84 * theme.scale,
                  fontWeight: '700',
                }}
              >
                {s.order.number}
              </T>
            </T>
          </View>
          <Card compact>
            <InfoRow
              icon="pin"
              label="픽업 장소"
              value={s.order.demo ? '데모 · 매장 픽업대' : '매장 픽업대'}
            />
          </Card>
        </>
      );
      primary = {
        label: '주문번호 다시 듣기',
        run: () => app.speak(`주문번호 ${s.order?.number || ''}`),
        disabled: app.busy,
      };
      secondary = [
        {
          label: '픽업 완료',
          run: app.finishPickup,
          disabled: app.busy,
        },
      ];
      break;
    case 'V5-13':
      body = subtitle('이용해 주셔서 감사합니다.');
      primary = { label: '새 주문 시작하기', run: () => d({ type: 'START_NEW_ORDER' }) };
      break;
    case 'SETTINGS':
      body = (
        <SettingsPanel
          value={s.settings}
          change={value => d({ type: 'SETTINGS', value })}
          replay={() => d({ type: 'REPLAY_TRAINING' })}
          chooseDiscovery={() => nav('START')}
          canChooseDiscovery={!s.request && !s.payment && !s.order && !s.recoveryRequired}
        />
      );
      primary = { label: '설정 마치기', run: () => d({ type: 'BACK' }) };
      break;
  }
  const shortTitle = s.flow === 'V5-05' || s.flow === 'V5-06' ? title
    : s.flow === 'V5-08' ? '장바구니' : s.flow === 'V5-11' ? '주문 현황'
    : topLabels[s.flow]?.replace(/^\d \/ \d\s*/, '') || title;
  const cartScreen = ['V5-05', 'V5-M1'].includes(s.flow);
  const pinSecondary = s.flow === 'V5-11' || (
    height >= 650 &&
    fontScale * theme.scale < 1.5 &&
    ['START', 'BLE_GUIDE', 'V5-O1', 'V5-O4', 'V5-01e', 'V5-03', 'V5-R1', 'V5-06s', 'V5-12', 'P02-C', 'P02-F'].includes(s.flow));
  const hero =
    s.flow === 'START'
      ? 'store'
      : s.flow === 'V5-01'
      ? 'radar'
      : s.flow === 'V5-01e'
      ? 'alert'
      : s.flow === 'V5-04' || s.flow === 'V5-09'
      ? 'loading'
      : s.flow === 'V5-10' || s.flow === 'V5-12' || s.flow === 'V5-13'
      ? 'check'
      : undefined;
  const screenMessage =
    s.flow === 'P02-V' || s.flow === 'V5-05c' || s.flow === 'V5-08' ? '' : s.message;
  // Waiting screens do not take focus (see above), so say what is happening.
  // Not while the browser's Bluetooth chooser is open on top of the page.
  const waitingStatus = ['V5-04', 'V5-09'].includes(s.flow) ? title :
    s.flow === 'P02-V' && !kakaoPaymentScreen && app.busy ? '결제 상태를 확인하고 있어요.' : '';
  const hideBack = ['BOOT', 'START', 'V5-O1', 'V5-09', 'P02-V', 'V5-10', 'V5-13'].includes(s.flow) ||
    (['PAYMENT_EXTERNAL', 'V5-12'].includes(s.flow) && app.busy);
  const hideSettings = ['SETTINGS', 'V5-09', 'PAYMENT_EXTERNAL', 'P02-V', 'V5-13'].includes(s.flow) ||
    (s.flow === 'V5-12' && app.busy);
  const showStaffHelp = s.settings.staffHelp && s.flow !== 'V5-13';
  const alertText = s.error === 'CHANGE_STORE' || kakaoPaymentScreen ? '' : s.error || s.storageNotice;
  // iPhone VoiceOver does not repeat an alert whose words have not changed,
  // even when its element is replaced (2nd 담기 press without an option was
  // silent). So every error first empties the region, then puts the words
  // back a moment later, with an unspoken no-break space every other time.
  const [alertShown, setAlertShown] = useState(alertText);
  useEffect(() => {
    setAlertShown('');
    if (!alertText) return;
    const timer = window.setTimeout(
      () => setAlertShown(alertText + (s.errorSeq % 2 ? '\u00a0' : '')),
      100,
    );
    return () => window.clearTimeout(timer);
  }, [alertText, s.errorSeq]);
  const statusMessage = app.listening
    ? '듣고 있어요. 찾을 이름을 말해 주세요.'
    : searchStatus || waitingStatus || s.notice || screenMessage;
  return (
    <ThemeContext.Provider value={theme}>
      <div className="visually-hidden" role="alert">
        <span>{alertShown}</span>
      </div>
      <div className="visually-hidden" role="status">
        {statusMessage || (typingScreen === screenKey && !s.error && !s.spokenQuery && typedResultMessage &&
          <TypedSearchNotice key={JSON.stringify([screenKey, s.query, typedResultMessage])} message={typedResultMessage} />
        )}
      </div>
      {/* On entry screens a fresh frame starts sequential navigation at the top. */}
      <div key={screenKey} className={`app-frame${entryScreen ? ' entry-frame' : ''}`} data-flow={s.flow} style={{ backgroundColor: theme.bg, color: theme.text, '--page': theme.bg, '--card': theme.card, '--divider': s.settings.dark ? theme.line : '#DCDDE2', '--muted': theme.muted, '--line': theme.line, '--scale': theme.scale, '--gutter': theme.compact ? '12px' : '20px' } as React.CSSProperties}>
        <View style={[st.header, { borderBottomWidth: 1.5, borderColor: titleScrolled ? (s.settings.dark ? theme.line : '#E1E2E6') : 'transparent' }]}>
          {!hideBack && (
            <button
              type="button"
              className="app-button header-button"
              onClick={() => d({ type: 'BACK' })}
            >
              <Icon name="back" size={30} color={theme.text} />
              <T style={{ fontSize: 20 * theme.scale, fontWeight: '700' }}>
                뒤로
              </T>
            </button>
          )}
          {/* Leave room for the navigation buttons when zoomed in or using large text. */}
          <div className="compact-title" aria-hidden="true">{titleScrolled && !theme.compact ? shortTitle : ''}</div>
          {!hideSettings && (
            <button
              type="button"
              className="app-button header-button"
              onClick={() => nav('SETTINGS')}
            >
              <T kind="section"><span aria-hidden="true">⚙ </span>{titles.SETTINGS}</T>
            </button>
          )}
        </View>
        <div className="scroll-area">
          <div className="screen-scroll" ref={scroll}>
            <div className="screen-content" ref={content} role="main">
              {hero && (
                <Icon
                  name={hero}
                  size={hero === 'radar' ? 120 : 64}
                  color={hero === 'loading' || hero === 'alert' ? theme.text : undefined}
                />
              )}
              {productHeading && <Photo large />}
              <h1 ref={heading} className="section-heading" style={{ fontSize: 26 * theme.scale }}
                aria-live={kakaoPaymentScreen && s.flow === 'P02-V' && !s.recoveryRequired ? 'polite' : undefined}>
                {title}
              </h1>
              {!!alertText &&
                (!s.error || !['E01', 'E02', 'E04', 'E05'].includes(s.flow)) && (
                  <View>
                    <T
                      style={{ color: s.settings.dark ? '#FFADB3' : theme.danger }}
                    >
                      {alertText}
                    </T>
                  </View>
                )}
              {body}
              {/* On the menu, filter messages ("음료 메뉴 2개") are announced by the
                  status region; repeating them under the list read as an extra item. */}
              {!!screenMessage && s.flow !== 'V5-05' && s.flow !== 'V5-02' && <T>{screenMessage}</T>}
              {!pinSecondary &&
                secondary.map((b, i) => (
                  <Button
                    key={i}
                    label={b.label}
                    hint={b.hint}
                    onPress={b.run}
                    disabled={b.disabled}
                  />
                ))}
            </div>
          </div>
          {hasMore && <div aria-hidden="true" className="more-hint"><span>아래에 더 있어요</span></div>}
        </div>
        {(cartScreen || primary || (pinSecondary && secondary.length > 0) || showStaffHelp) && <div className="fixed-footer" data-testid="fixed-footer">
          {cartScreen ? (
            <CartBar
              testID="primary-action"
              quantity={cartCount}
              unit={cartUnit}
              total={cartQuote ? money(cartQuote.total) : s.cart.length ? '금액 확인 필요' : '0원'}
              onPress={() => nav('V5-08')}
              disabled={!s.cart.length}
            />
          ) : primary && (
            <Button
              testID="primary-action"
              primary={!primary.neutral}
              label={primary.label}
              hint={primary.hint}
              onPress={primary.run}
              disabled={primary.disabled}
            />
          )}
          {pinSecondary &&
            secondary.map(b => (
              <Button
                key={b.label}
                label={b.label}
                hint={b.hint}
                onPress={b.run}
                disabled={b.disabled}
              />
            ))}
          {showStaffHelp && <Button
            appearance="utility"
            label="직원 도움"
            disabled={s.flow === 'V5-12' && app.busy}
            icon={<Icon name="staff" size={24} color={theme.text} />}
            onPress={help}
          />}
        </div>}
      </div>
      {dialog}
    </ThemeContext.Provider>
  );
}
// A row that shows or hides the items from the most recent order. A real
// button with aria-expanded, so a screen reader reads the whole row as one
// item: "최근 주문 메뉴 2개, 축소됨". The <details>/<summary> it replaces was
// read in pieces on iPhone.
function Foldable({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="frequent-menu">
      <button
        type="button"
        className="frequent-toggle"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {label}
        <span aria-hidden="true" />
      </button>
      {open && <div className="menu-items">{children}</div>}
    </div>
  );
}
function AddedSheet({ summary, unit, total, menu, cart }: {
  summary?: PricedLine; unit: string; total?: number; menu: () => void; cart: () => void;
}) {
  const sheet = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const theme = useContext(ThemeContext);
  useEffect(() => {
    const el = sheet.current;
    el?.showModal();
    title.current?.focus();
    return () => el?.close();
  }, []);
  return (
    <dialog ref={sheet} className="added-sheet" aria-labelledby="added-title"
      style={{ background: theme.card, color: theme.text }}
      onCancel={event => { event.preventDefault(); menu(); }}>
      <div>
        <h2 id="added-title" ref={title} tabIndex={-1} className="section-heading">장바구니에 담았어요</h2>
        {summary && <InfoRow icon="bag" label="방금 담은 메뉴"
          value={[summary.name, ...summary.labels, `${summary.quantity}${unit}`].join(' · ')} />}
        <Button primary label={total === undefined ? '장바구니로 이동' : `장바구니로 이동 · ${money(total)}`} onPress={cart} />
        <Button label="메뉴 더 고르기" onPress={menu} />
      </div>
    </dialog>
  );
}
function Receipt({ value, products }: { value: Quote; products: Product[] }) {
  return (
    <Card>
      <T kind="section">주문 내용</T>
      {value.items.map((l, i) => (
        <View key={i} style={{ gap: 6 }}>
          <T>
            {l.name} {l.quantity}
            {unit(products, [l.productId])}
          </T>
          <T kind="small">{l.labels.join(', ')}</T>
          <T>{money(l.total)}</T>
        </View>
      ))}
      <T kind="section">합계 {money(value.total)}</T>
    </Card>
  );
}
function SettingsPanel({
  value,
  change,
  replay,
  chooseDiscovery,
  canChooseDiscovery,
}: {
  value: Settings;
  change: (v: Partial<Settings>) => void;
  replay: () => void;
  chooseDiscovery: () => void;
  canChooseDiscovery: boolean;
}) {
  const toggles = [
    ['large', '큰 글씨', '글자를 더 크게'],
    ['contrast', '고대비', '글자와 배경 대비를 더 강하게'],
    ['dark', '어두운 화면', '검은 바탕에 밝은 글자'],
    ['quickOptions', '기본 옵션 빠르게 담기', '옵션 화면 없이 기본값으로 담기'],
    ['staffHelp', '직원에게 보여주기', '켜면 화면 아래에 ‘직원 도움’ 버튼이 표시돼요'],
  ] as const;
  return (
    <>
      {toggles.map(([k, label, detail]) => (
        <button type="button" key={k} className="setting-row" role="switch" aria-label={label}
          aria-checked={value[k]} aria-describedby={`setting-${k}`} onClick={() => change({ [k]: !value[k] })}>
          <span className="setting-copy"><strong>{label}</strong><span id={`setting-${k}`}>{detail}</span></span>
          <span className="switch-state" aria-hidden="true">
            {value[k] ? '켬' : '끔'}<span className="switch-track" />
          </span>
        </button>
      ))}
      <Button label="사용법 다시 듣기" onPress={replay} disabled={!canChooseDiscovery} />
      <Button label="매장 찾기 방식 선택" onPress={chooseDiscovery} disabled={!canChooseDiscovery} />
    </>
  );
}
