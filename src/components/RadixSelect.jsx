import React from 'react';
import * as Select from '@radix-ui/react-select';
import { ChevronDown, Check } from 'lucide-react';

export default function RadixSelect({ value, onValueChange, options = [], groups = null, placeholder = 'Select...', style }) {
  return (
    <Select.Root value={value} onValueChange={onValueChange}>
      <Select.Trigger className="rx-select-trigger" style={style}>
        <Select.Value placeholder={placeholder} />
        <Select.Icon>
          <ChevronDown size={14} style={{ color: 'var(--text-muted)' }} />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content className="rx-select-content" position="popper" sideOffset={5}>
          <Select.Viewport>
            {groups ? groups.map(group => (
              <Select.Group key={group.label}>
                <Select.Label className="rx-select-label">{group.label}</Select.Label>
                {group.items.map(item => (
                  <Select.Item key={item.value} value={item.value} className="rx-select-item">
                    <Select.ItemText>{item.label}</Select.ItemText>
                    <Select.ItemIndicator>
                      <Check size={13} />
                    </Select.ItemIndicator>
                  </Select.Item>
                ))}
              </Select.Group>
            )) : options.map(item => (
              <Select.Item key={item.value} value={item.value} className="rx-select-item">
                <Select.ItemText>{item.label}</Select.ItemText>
                <Select.ItemIndicator>
                  <Check size={13} />
                </Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
