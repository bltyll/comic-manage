'use client';

import { useState, useEffect } from 'react';
import { Form, Input, Button, Card, message, Switch } from 'antd';
import { SaveOutlined } from '@ant-design/icons';

interface Settings {
  commentary_style_directive: string;
}

export default function SettingsPage() {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch('/api/settings')
      .then((res) => res.json())
      .then((data) => {
        form.setFieldsValue(data);
      })
      .catch(console.error);
  }, [form]);

  const handleSave = async (values: Settings) => {
    setLoading(true);
    try {
      await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      message.success('保存成功');
    } catch {
      message.error('保存失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <h2>系统配置</h2>
      <Card>
        <Form
          form={form}
          layout="vertical"
          onFinish={handleSave}
        >
          <Form.Item
            name="commentary_style_directive"
            label="解说风格指令"
            tooltip="用于控制解说文案的生成风格，如：口语化、强悬念、适合短视频节奏等"
          >
            <Input.TextArea
              rows={4}
              placeholder="例如：口语化、强悬念、每3句设钩子、适合短视频节奏"
            />
          </Form.Item>

          <Form.Item>
            <Button
              type="primary"
              htmlType="submit"
              loading={loading}
              icon={<SaveOutlined />}
            >
              保存配置
            </Button>
          </Form.Item>
        </Form>
      </Card>
    </div>
  );
}
