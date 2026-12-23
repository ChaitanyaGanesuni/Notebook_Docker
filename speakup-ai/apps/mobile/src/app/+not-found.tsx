import { useRouter } from 'expo-router';
import { Button, Screen } from '@/ui';

export default function NotFound() {
  const router = useRouter();
  return <Screen title="This page does not exist"><Button label="Go to Home" onPress={() => router.replace('/')} /></Screen>;
}
