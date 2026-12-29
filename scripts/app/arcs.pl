# Lucide writes the two flags of an arc without spaces ("0 0010-10"); macOS misreads that, so this puts the spaces back.
my $n = qr/-?(?:\d+\.?\d*|\.\d+)/;
s/([aA])((?:[\s,]*$n[\s,]*$n[\s,]*$n[\s,]*[01][\s,]*[01][\s,]*$n[\s,]*$n)+)/my ($c, $b) = ($1, $2); $b =~ s{[\s,]*($n)[\s,]*($n)[\s,]*($n)[\s,]*([01])[\s,]*([01])[\s,]*($n)[\s,]*($n)}{ $1 $2 $3 $4 $5 $6 $7}g; "$c$b"/ge if /\bd="/;
