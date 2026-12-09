import { Avatar, AVATAR_NAMES } from './Avatar';
import { NAME_MAX } from '../../shared/rooms';
import { play } from '../lib/sound';

const SUGGEST = ['해님', '달님', '별님', '바람', '구름', '보름달', '무지개', '단풍', '솔방울', '꽃님'];

export function ProfilePicker({
  name,
  avatar,
  onName,
  onAvatar,
}: {
  name: string;
  avatar: number;
  onName: (n: string) => void;
  onAvatar: (a: number) => void;
}) {
  return (
    <div className="profile-picker">
      <label className="field">
        <span className="field-label">닉네임 (진짜 이름 말고 별명을 써요)</span>
        <div className="name-row">
          <input
            className="text-input"
            value={name}
            maxLength={NAME_MAX}
            placeholder="예: 보름달"
            onChange={(e) => onName(e.target.value)}
            autoComplete="off"
          />
          <button
            type="button"
            className="btn small"
            onClick={() => {
              play('click');
              onName(SUGGEST[Math.floor(Math.random() * SUGGEST.length)] + Math.floor(Math.random() * 90 + 10));
            }}
          >
            🎲 아무거나
          </button>
        </div>
      </label>
      <div className="field">
        <span className="field-label">캐릭터 고르기</span>
        <div className="avatar-grid">
          {AVATAR_NAMES.map((n, i) => (
            <button
              key={i}
              type="button"
              className={'avatar-choice' + (avatar === i ? ' on' : '')}
              onClick={() => {
                play('click');
                onAvatar(i);
              }}
              aria-label={n}
            >
              <Avatar id={i} size={64} />
              <small>{n}</small>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
